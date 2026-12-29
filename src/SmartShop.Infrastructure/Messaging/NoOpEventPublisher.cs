using SmartShop.Shared.Messaging;

namespace SmartShop.Infrastructure.Messaging;

/// <summary>
/// Publisher dùng khi không cấu hình Kafka:BootstrapServers (stack cloud free).
/// Giữ IEventPublisher resolvable mà không mở producer hay retry outbox vô ích.
/// </summary>
public sealed class NoOpEventPublisher : IEventPublisher
{
    public Task PublishAsync(string topic, string key, string payload, CancellationToken ct = default)
        => Task.CompletedTask;
}
