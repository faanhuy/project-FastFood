using System.Diagnostics;
using System.Text;
using Confluent.Kafka;

namespace SmartShop.Shared.Messaging;

/// <summary>
/// Truyền W3C <c>traceparent</c> qua Kafka header để nối trace producer → consumer.
/// Dùng <see cref="Activity"/> có sẵn của .NET, không cần OTel exporter.
/// </summary>
public static class KafkaTrace
{
    public const string TraceParentHeader = "traceparent";

    /// <summary>Ghi traceparent của activity hiện tại (nếu đang có trace) vào header message.</summary>
    public static void Inject(Headers headers, Activity? activity = null)
    {
        activity ??= Activity.Current;
        if (activity?.Id is { } id)
            headers.Add(TraceParentHeader, Encoding.UTF8.GetBytes(id));
    }

    /// <summary>
    /// Tạo activity con từ traceparent của message. Caller phải Stop() khi xử lý xong.
    /// Trả null nếu message không mang trace (message cũ / producer chưa có Activity).
    /// </summary>
    public static Activity? StartConsumerActivity(Headers? headers, string name)
    {
        if (headers?.TryGetLastBytes(TraceParentHeader, out var bytes) != true)
            return null;

        var activity = new Activity(name);
        activity.SetParentId(Encoding.UTF8.GetString(bytes));
        activity.Start();
        return activity;
    }
}
