using System.Text;
using System.Text.Json;
using Confluent.Kafka;
using FluentValidation;
using MediatR;
using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.Hosting;
using Microsoft.Extensions.Logging;
using SmartShop.Application.Common.Exceptions;
using SmartShop.Application.Features.Orders.Commands.ApplyShipmentStatus;
using SmartShop.Contracts.Events;
using SmartShop.Domain.Common.Exceptions;
using SmartShop.Shared.Messaging;

namespace SmartShop.Infrastructure.Messaging;

/// <summary>
/// Nghe ShipmentStatusChanged từ Delivery và áp trạng thái lên đơn ở Core. Đây là consumer Kafka đầu tiên của Core:
/// chỉ lo phần Kafka (vòng đọc, commit, retry, bỏ message hỏng); nghiệp vụ nằm ở
/// <see cref="ApplyShipmentStatusCommandHandler"/>.
///
/// Kafka giao message "ít nhất một lần" nên có thể nhận trùng; handler chặn trùng bằng inbox theo EventId.
/// Offset chỉ commit SAU khi xử lý xong — service chết giữa chừng thì message được giao lại.
/// </summary>
public class ShipmentStatusConsumer(
    IConfiguration configuration,
    IServiceScopeFactory scopeFactory,
    ILogger<ShipmentStatusConsumer> logger) : BackgroundService
{
    private static readonly TimeSpan RetryDelay = TimeSpan.FromSeconds(5);
    private const int MaxRetries = 5;

    // Exponential backoff: 1s, 2s, 4s, 8s, 16s (cap 30s) trước khi đẩy DLQ.
    private static TimeSpan BackoffFor(int attempt) =>
        TimeSpan.FromSeconds(Math.Min(Math.Pow(2, attempt - 1), 30));

    // Producer (Delivery) serialize bằng JsonSerializer mặc định (PascalCase); Web defaults đọc
    // không phân biệt hoa/thường. Đổi một phía là vỡ contract — xem quy ước ở EventTopics.
    private static readonly JsonSerializerOptions JsonOptions = new(JsonSerializerDefaults.Web);

    // Consume() chặn thread nên chạy trên thread pool riêng, không giữ lại quá trình khởi động của host.
    protected override Task ExecuteAsync(CancellationToken stoppingToken) =>
        Task.Run(() => RunAsync(stoppingToken), stoppingToken);

    private async Task RunAsync(CancellationToken ct)
    {
        while (!ct.IsCancellationRequested)
        {
            try
            {
                await ConsumeSessionAsync(ct);
            }
            catch (OperationCanceledException) when (ct.IsCancellationRequested)
            {
                break;
            }
            catch (Exception ex)
            {
                // Không để exception thoát ra: BackgroundService ném lỗi sẽ dừng cả host, kéo theo HTTP ngừng phục vụ.
                logger.LogError(ex, "Shipment status consumer failed. Restarting in {Delay}.", RetryDelay);

                try { await Task.Delay(RetryDelay, ct); }
                catch (OperationCanceledException) { break; }
            }
        }
    }

    private async Task ConsumeSessionAsync(CancellationToken ct)
    {
        var groupId = configuration["Kafka:DeliveryStatusGroupId"] ?? "core-delivery-status";
        var config = new ConsumerConfig
        {
            BootstrapServers = configuration["Kafka:BootstrapServers"],
            GroupId = groupId,
            // Group mới đọc từ đầu: event cũ vẫn phải áp được trạng thái (inbox chặn trùng, guard thứ tự chặn lùi).
            AutoOffsetReset = AutoOffsetReset.Earliest,
            EnableAutoCommit = false,
            // Consumer khởi động trước producer vẫn subscribe được (topic tự tạo khi broker cho phép).
            AllowAutoCreateTopics = true
        };

        using var consumer = new ConsumerBuilder<string, string>(config)
            .SetErrorHandler((_, e) => logger.LogWarning(
                "Kafka consumer error: {Reason} (code={Code}, fatal={Fatal})", e.Reason, e.Code, e.IsFatal))
            .Build();

        string[] topics = [EventTopics.ShipmentStatusChanged];
        consumer.Subscribe(topics);
        logger.LogInformation(
            "Shipment status consumer subscribed to {Topics} (group {GroupId}).",
            string.Join(", ", topics), groupId);

        try
        {
            while (!ct.IsCancellationRequested)
            {
                ConsumeResult<string, string> result;
                try
                {
                    result = consumer.Consume(ct);
                }
                catch (ConsumeException ex) when (!ex.Error.IsFatal)
                {
                    logger.LogWarning(ex, "Kafka consume error: {Reason}", ex.Error.Reason);
                    await Task.Delay(RetryDelay, ct);
                    continue;
                }

                var trace = KafkaTrace.StartConsumerActivity(
                    result.Message.Headers, "kafka.consume " + result.Topic);
                try
                {
                    await ProcessWithRetryAsync(result, ct);
                }
                finally
                {
                    trace?.Stop();
                }
                CommitQuietly(consumer, result);
            }
        }
        finally
        {
            CloseQuietly(consumer);
        }
    }

    private async Task ProcessWithRetryAsync(ConsumeResult<string, string> result, CancellationToken ct)
    {
        var attempt = 0;
        while (true)
        {
            attempt++;
            try
            {
                using var scope = scopeFactory.CreateScope();
                var evt = Deserialize(result.Message.Value ?? string.Empty);

                var sender = scope.ServiceProvider.GetRequiredService<ISender>();
                await sender.Send(new ApplyShipmentStatusCommand(evt), ct);

                logger.LogInformation(
                    "Handled {Topic} (key={Key}, partition={Partition}, offset={Offset}, correlationId={CorrelationId}).",
                    result.Topic, result.Message.Key, result.Partition.Value, result.Offset.Value,
                    CorrelationId(result));
                return;
            }
            catch (Exception ex) when (ex is InvalidIntegrationEventException or ValidationException or NotFoundException)
            {
                // Message hỏng hoặc trỏ tới đơn không còn tồn tại: thử lại bao nhiêu lần cũng vậy
                // → đẩy DLQ để không kẹt partition.
                await SendToDeadLetterAsync(result, ex, ct);
                return;
            }
            catch (Exception ex) when (ex is not OperationCanceledException)
            {
                if (attempt >= MaxRetries)
                {
                    await SendToDeadLetterAsync(result, ex, ct);
                    return;
                }

                var delay = BackoffFor(attempt);
                logger.LogWarning(ex,
                    "Failed to handle {Topic} (key={Key}, offset={Offset}, correlationId={CorrelationId}). " +
                    "Attempt {Attempt}/{Max}. Retrying in {Delay}.",
                    result.Topic, result.Message.Key, result.Offset.Value, CorrelationId(result),
                    attempt, MaxRetries, delay);
                await Task.Delay(delay, ct);
            }
        }
    }

    private async Task SendToDeadLetterAsync(
        ConsumeResult<string, string> result, Exception ex, CancellationToken ct)
    {
        using var scope = scopeFactory.CreateScope();
        var publisher = scope.ServiceProvider.GetRequiredService<IEventPublisher>();

        // Envelope giữ payload gốc + context để replay/điều tra sau.
        var envelope = JsonSerializer.Serialize(new
        {
            originalTopic = result.Topic,
            error = ex.Message,
            correlationId = CorrelationId(result),
            failedAt = DateTime.UtcNow,
            payload = result.Message.Value
        });

        await publisher.PublishAsync(
            EventTopics.DeadLetter(result.Topic), result.Message.Key ?? string.Empty, envelope, ct);

        logger.LogError(ex,
            "Sent {Topic} (key={Key}, partition={Partition}, offset={Offset}) to {DlqTopic}.",
            result.Topic, result.Message.Key, result.Partition.Value, result.Offset.Value,
            EventTopics.DeadLetter(result.Topic));
    }

    private static string? CorrelationId(ConsumeResult<string, string> result)
    {
        if (result.Message.Headers?.TryGetLastBytes("correlation-id", out var bytes) == true)
            return Encoding.UTF8.GetString(bytes);
        return null;
    }

    private static ShipmentStatusChangedIntegrationEvent Deserialize(string payload)
    {
        try
        {
            return JsonSerializer.Deserialize<ShipmentStatusChangedIntegrationEvent>(payload, JsonOptions)
                ?? throw new InvalidIntegrationEventException("Shipment status payload is null.");
        }
        catch (JsonException ex)
        {
            throw new InvalidIntegrationEventException("Shipment status payload is not valid JSON.", ex);
        }
    }

    private void CommitQuietly(IConsumer<string, string> consumer, ConsumeResult<string, string> result)
    {
        try
        {
            consumer.Commit(result);
        }
        catch (KafkaException ex)
        {
            // Inbox idempotent nên message được giao lại sau rebalance cũng không sao.
            logger.LogWarning(ex,
                "Could not commit offset {Offset} on {Topic}; the message may be delivered again.",
                result.Offset.Value, result.Topic);
        }
    }

    private void CloseQuietly(IConsumer<string, string> consumer)
    {
        try
        {
            // Commit offset cuối và rời group gọn gàng để partition được chia lại ngay.
            consumer.Close();
        }
        catch (Exception ex)
        {
            logger.LogWarning(ex, "Kafka consumer did not close cleanly.");
        }
    }
}
