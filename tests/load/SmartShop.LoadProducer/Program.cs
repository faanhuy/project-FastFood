using System.Diagnostics;
using System.Text.Json;
using Confluent.Kafka;
using SmartShop.Contracts.Events;

namespace SmartShop.LoadProducer;

/// <summary>
/// Bơm <see cref="OrderReadyForDeliveryIntegrationEvent"/> vào Kafka theo rate cấu hình để đo tải
/// "50 đơn/phút" của Delivery service (mỗi event tạo tối đa một shipment).
///
/// Serialize bằng <c>JsonSerializer.Serialize()</c> mặc định (PascalCase) đúng quy ước producer thật ở
/// <see cref="EventTopics"/>: consumer đọc bằng <c>JsonSerializerDefaults.Web</c>. Đổi casing ở đây là
/// consumer không deserialize được.
/// </summary>
internal static class Program
{
    private const int ExitOk = 0;
    private const int ExitError = 1;

    private static async Task<int> Main(string[] args)
    {
        Console.OutputEncoding = System.Text.Encoding.UTF8;

        if (args.Any(a => a is "--help" or "-h" or "/?"))
        {
            PrintHelp();
            return ExitOk;
        }

        if (!TryParseOptions(args, out var options, out var parseError))
        {
            Console.Error.WriteLine($"Tham số không hợp lệ: {parseError}");
            Console.Error.WriteLine();
            PrintHelp();
            return ExitError;
        }

        return await RunAsync(options);
    }

    private static async Task<int> RunAsync(LoadOptions options)
    {
        var interval = TimeSpan.FromSeconds(60.0 / options.Rate);
        var duration = TimeSpan.FromSeconds(options.DurationSeconds);

        Console.WriteLine(
            $"Bơm {options.Rate} event/phút vào topic '{options.Topic}' ({options.BootstrapServers}) trong {options.DurationSeconds}s...");
        Console.WriteLine("Nhấn Ctrl+C để dừng sớm.");

        using var cts = new CancellationTokenSource();
        ConsoleCancelEventHandler onCancel = (_, e) =>
        {
            if (cts.IsCancellationRequested)
                return; // nhấn lần 2: để process thoát ngay

            e.Cancel = true; // lần 1: dừng vòng lặp để flush sạch rồi thoát
            cts.Cancel();
        };
        Console.CancelKeyPress += onCancel;

        var config = new ProducerConfig
        {
            BootstrapServers = options.BootstrapServers,
            Acks = Acks.All,
            // Broker chết thì ProduceAsync ném lỗi sau 10s, không treo 5 phút theo mặc định của Kafka.
            MessageTimeoutMs = 10_000,
        };

        using var producer = new ProducerBuilder<string, string>(config).Build();

        var stopwatch = Stopwatch.StartNew();
        var sent = 0;
        var nextSendAt = TimeSpan.Zero; // mốc gửi lý tưởng, cộng dồn interval để không trôi

        try
        {
            while (!cts.IsCancellationRequested && stopwatch.Elapsed < duration)
            {
                var sequence = sent + 1;
                var evt = CreateEvent(sequence);
                var json = JsonSerializer.Serialize(evt);

                try
                {
                    await producer.ProduceAsync(
                        options.Topic,
                        new Message<string, string> { Key = evt.OrderId.ToString(), Value = json },
                        cts.Token);
                }
                catch (OperationCanceledException) when (cts.IsCancellationRequested)
                {
                    break;
                }
                catch (ProduceException<string, string> ex)
                {
                    // Kafka không chạy / sai địa chỉ / timeout: báo gọn, thoát bằng mã 1, không in stack trace.
                    Console.Error.WriteLine($"Không gửi được event #{sequence}: {ex.Error.Reason}");
                    Console.Error.WriteLine(
                        $"Kiểm tra Kafka đang chạy ở '{options.BootstrapServers}' (ví dụ: docker compose up -d).");
                    return ExitError;
                }
                catch (KafkaException ex)
                {
                    Console.Error.WriteLine($"Lỗi Kafka: {ex.Error.Reason}");
                    return ExitError;
                }

                sent++;
                if (sent % 10 == 0)
                    PrintProgress(sent, stopwatch.Elapsed);

                nextSendAt += interval;
                var remaining = nextSendAt - stopwatch.Elapsed;

                if (remaining < -interval)
                {
                    // Kafka chậm làm tụt nhịp quá một interval: đồng bộ lại mốc thay vì bắn bù dồn dập.
                    nextSendAt = stopwatch.Elapsed;
                }
                else if (remaining > TimeSpan.Zero)
                {
                    try
                    {
                        await Task.Delay(remaining, cts.Token);
                    }
                    catch (OperationCanceledException)
                    {
                        break;
                    }
                }
            }
        }
        finally
        {
            Console.CancelKeyPress -= onCancel;
            stopwatch.Stop();
            producer.Flush(TimeSpan.FromSeconds(10));
        }

        PrintSummary(sent, stopwatch.Elapsed, options);
        return ExitOk;
    }

    private static OrderReadyForDeliveryIntegrationEvent CreateEvent(int sequence) => new(
        EventId: Guid.NewGuid(),
        OrderId: Guid.NewGuid(),
        UserId: Guid.NewGuid(),
        StoreId: Guid.NewGuid(),
        OrderCode: $"LOAD-{DateTime.UtcNow:yyyyMMdd}-{sequence:D5}",
        CodAmount: 150_000m,
        RecipientName: "Load Test",
        RecipientPhone: "0900000000",
        AddressLine: "123 Đường Load Test",
        WardName: "Phường Bến Nghé",
        ProvinceName: "TP. Hồ Chí Minh",
        ItemCount: 2,
        TotalAmount: 150_000m,
        OccurredAt: DateTime.UtcNow);

    private static void PrintProgress(int sent, TimeSpan elapsed)
    {
        var seconds = elapsed.TotalSeconds;
        var actualRate = seconds > 0 ? sent * 60.0 / seconds : 0;
        Console.WriteLine($"[{seconds,7:F1}s] đã gửi {sent,5} event · rate thực tế {actualRate,6:F1} event/phút");
    }

    private static void PrintSummary(int sent, TimeSpan elapsed, LoadOptions options)
    {
        var seconds = Math.Max(elapsed.TotalSeconds, 0.001);
        var actualRate = sent * 60.0 / seconds;

        Console.WriteLine();
        Console.WriteLine(
            $"Tổng kết: đã gửi {sent} event trong {seconds:F1}s (~{actualRate:F1} event/phút, mục tiêu {options.Rate}).");
        Console.WriteLine("Kiểm tra kết quả:");
        Console.WriteLine("  - Metrics: GET http://localhost:5292/metrics → delivery_order_ready_events_processed_total");
        Console.WriteLine("  - DB: đếm shipment mới trong bảng Shipments của Delivery (mỗi event tạo tối đa 1 shipment).");
        Console.WriteLine("  - Đo tải đọc song song: k6 run tests/load/delivery-api.js");
    }

    private static bool TryParseOptions(string[] args, out LoadOptions options, out string? error)
    {
        options = LoadOptions.Default;
        error = null;

        for (var i = 0; i < args.Length; i++)
        {
            var name = args[i];
            var value = i + 1 < args.Length ? args[i + 1] : null;

            switch (name)
            {
                case "--rate":
                    if (!TryParsePositiveInt(value, out var rate))
                    {
                        error = "--rate cần một số nguyên dương (event/phút).";
                        return false;
                    }

                    options = options with { Rate = rate };
                    i++;
                    break;

                case "--duration":
                    if (!TryParsePositiveInt(value, out var duration))
                    {
                        error = "--duration cần một số nguyên dương (giây).";
                        return false;
                    }

                    options = options with { DurationSeconds = duration };
                    i++;
                    break;

                case "--bootstrap":
                    if (string.IsNullOrWhiteSpace(value))
                    {
                        error = "--bootstrap cần giá trị host:port.";
                        return false;
                    }

                    options = options with { BootstrapServers = value };
                    i++;
                    break;

                case "--topic":
                    if (string.IsNullOrWhiteSpace(value))
                    {
                        error = "--topic cần tên topic.";
                        return false;
                    }

                    options = options with { Topic = value };
                    i++;
                    break;

                default:
                    error = $"không nhận diện được '{name}'.";
                    return false;
            }
        }

        return true;
    }

    private static bool TryParsePositiveInt(string? value, out int result) =>
        int.TryParse(value, out result) && result > 0;

    private static void PrintHelp()
    {
        Console.WriteLine("""
            SmartShop.LoadProducer - bơm OrderReadyForDelivery event vào Kafka để đo tải Delivery.

            Cách dùng:
              dotnet run --project tests/load/SmartShop.LoadProducer -- [tùy chọn]

            Tùy chọn:
              --rate <event/phút>     Số event bơm mỗi phút (mặc định 50).
              --duration <giây>       Thời gian bơm (mặc định 60).
              --bootstrap <host:port> Kafka bootstrap servers (mặc định localhost:9092).
              --topic <tên>           Topic đích (mặc định smartshop.order.ready-for-delivery).
              -h, --help              In hướng dẫn này.

            Ví dụ:
              dotnet run --project tests/load/SmartShop.LoadProducer -- --rate 50 --duration 120

            Yêu cầu Kafka + Delivery API đang chạy. Sau khi bơm, xem GET http://localhost:5292/metrics
            và đếm shipment trong DB để đối chiếu.
            """);
    }

    private sealed record LoadOptions(int Rate, int DurationSeconds, string BootstrapServers, string Topic)
    {
        public static LoadOptions Default { get; } =
            new(50, 60, "localhost:9092", EventTopics.OrderReadyForDelivery);
    }
}
