using System.Collections.Concurrent;
using System.Globalization;
using System.Text;

namespace SmartShop.Delivery.Application.Common.Metrics;

/// <summary>
/// Bộ đếm in-memory xuất theo format Prometheus tại <c>GET /metrics</c>.
/// Singleton, tăng bằng Interlocked để an toàn khi consumer + HTTP chạy song song.
/// Chưa gắn exporter OTel — đủ cho dashboard/scrape cơ bản và đo khi load test.
/// </summary>
public class DeliveryMetrics
{
    // Biên bucket (giây) cho độ trễ xử lý event; đủ mịn để thấy p95 khi load test.
    private static readonly double[] DurationBuckets =
        [0.005, 0.01, 0.025, 0.05, 0.1, 0.25, 0.5, 1, 2.5, 5, 10];

    private long _orderReadyEvents;
    private long _statusUpdateRequests;
    private long _codRemittanceChanges;
    private readonly ConcurrentDictionary<string, long> _statusUpdatesByStatus = new();

    // Histogram độ trễ: chỉ tăng bucket đầu tiên >= giá trị, cộng dồn khi xuất (Prometheus yêu cầu cumulative).
    private readonly long[] _orderReadyDurationBuckets = new long[DurationBuckets.Length];
    private long _orderReadyDurationCount;
    private long _orderReadyDurationSumMicros; // micro-giây: cộng bằng Interlocked, không mất chính xác

    public void OrderReadyEventProcessed() => Interlocked.Increment(ref _orderReadyEvents);

    /// <summary>Ghi độ trễ xử lý một event OrderReadyForDelivery vào histogram.</summary>
    public void ObserveOrderReadyDuration(TimeSpan duration)
    {
        var seconds = duration.TotalSeconds;
        for (var i = 0; i < DurationBuckets.Length; i++)
        {
            if (seconds <= DurationBuckets[i])
            {
                Interlocked.Increment(ref _orderReadyDurationBuckets[i]);
                break;
            }
        }

        Interlocked.Increment(ref _orderReadyDurationCount);
        Interlocked.Add(ref _orderReadyDurationSumMicros, (long)(duration.TotalMilliseconds * 1000));
    }

    public void StatusUpdateRequested(string toStatus)
    {
        Interlocked.Increment(ref _statusUpdateRequests);
        _statusUpdatesByStatus.AddOrUpdate(toStatus, 1, (_, value) => value + 1);
    }

    public void CodRemittanceChanged(int count)
    {
        if (count > 0) Interlocked.Add(ref _codRemittanceChanges, count);
    }

    public string ToPrometheusText()
    {
        var sb = new StringBuilder();

        sb.AppendLine("# HELP delivery_order_ready_events_processed_total OrderReadyForDelivery messages handled.");
        sb.AppendLine("# TYPE delivery_order_ready_events_processed_total counter");
        sb.AppendLine($"delivery_order_ready_events_processed_total {Interlocked.Read(ref _orderReadyEvents)}");

        sb.AppendLine("# HELP delivery_order_ready_duration_seconds Processing time of one OrderReadyForDelivery message.");
        sb.AppendLine("# TYPE delivery_order_ready_duration_seconds histogram");
        long cumulative = 0;
        for (var i = 0; i < DurationBuckets.Length; i++)
        {
            cumulative += Interlocked.Read(ref _orderReadyDurationBuckets[i]);
            sb.AppendLine(
                $"delivery_order_ready_duration_seconds_bucket{{le=\"{DurationBuckets[i].ToString(CultureInfo.InvariantCulture)}\"}} {cumulative}");
        }

        var durationCount = Interlocked.Read(ref _orderReadyDurationCount);
        sb.AppendLine($"delivery_order_ready_duration_seconds_bucket{{le=\"+Inf\"}} {durationCount}");
        sb.AppendLine(
            $"delivery_order_ready_duration_seconds_sum {(Interlocked.Read(ref _orderReadyDurationSumMicros) / 1_000_000.0).ToString(CultureInfo.InvariantCulture)}");
        sb.AppendLine($"delivery_order_ready_duration_seconds_count {durationCount}");

        sb.AppendLine("# HELP delivery_status_update_requests_total Status update requests accepted.");
        sb.AppendLine("# TYPE delivery_status_update_requests_total counter");
        sb.AppendLine($"delivery_status_update_requests_total {Interlocked.Read(ref _statusUpdateRequests)}");

        sb.AppendLine("# HELP delivery_status_updates_by_status_total Status update requests by target status.");
        sb.AppendLine("# TYPE delivery_status_updates_by_status_total counter");
        foreach (var (status, value) in _statusUpdatesByStatus)
            sb.AppendLine($"delivery_status_updates_by_status_total{{status=\"{status}\"}} {value}");

        sb.AppendLine("# HELP delivery_cod_remittance_changes_total COD remittance rows created/updated.");
        sb.AppendLine("# TYPE delivery_cod_remittance_changes_total counter");
        sb.AppendLine($"delivery_cod_remittance_changes_total {Interlocked.Read(ref _codRemittanceChanges)}");

        return sb.ToString();
    }
}
