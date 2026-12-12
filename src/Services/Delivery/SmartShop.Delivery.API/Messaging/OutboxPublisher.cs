using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.Hosting;
using Microsoft.Extensions.Logging;
using SmartShop.Contracts.Events;
using SmartShop.Delivery.Application.Common.Interfaces;
using SmartShop.Delivery.Domain.Interfaces;
using SmartShop.Shared.Messaging;

namespace SmartShop.Delivery.API.Messaging;

/// <summary>
/// Poll outbox của Delivery và publish sang Kafka (copy logic OutboxPublisherBackgroundService của Core).
/// Poll 3s, batch 20, publish xong MarkPublished / lỗi thì MarkFailed rồi SaveChanges một lần.
/// </summary>
public class OutboxPublisher(
    IServiceScopeFactory scopeFactory,
    ILogger<OutboxPublisher> logger) : BackgroundService
{
    private static readonly TimeSpan PollInterval = TimeSpan.FromSeconds(3);
    private const int BatchSize = 20;

    protected override async Task ExecuteAsync(CancellationToken stoppingToken)
    {
        while (!stoppingToken.IsCancellationRequested)
        {
            try
            {
                await PublishPendingBatchAsync(stoppingToken);
            }
            catch (Exception ex)
            {
                logger.LogError(ex, "Outbox publisher loop failed");
            }

            try { await Task.Delay(PollInterval, stoppingToken); }
            catch (TaskCanceledException) { /* shutting down */ }
        }
    }

    private async Task PublishPendingBatchAsync(CancellationToken ct)
    {
        using var scope = scopeFactory.CreateScope();
        var outboxRepository = scope.ServiceProvider.GetRequiredService<IOutboxRepository>();
        var eventPublisher = scope.ServiceProvider.GetRequiredService<IEventPublisher>();
        var unitOfWork = scope.ServiceProvider.GetRequiredService<IUnitOfWork>();

        var pending = await outboxRepository.GetPendingBatchAsync(BatchSize, ct);
        if (pending.Count == 0)
            return;

        foreach (var message in pending)
        {
            try
            {
                var topic = ResolveTopic(message.EventType);
                await eventPublisher.PublishAsync(topic, message.AggregateKey, message.Payload, ct);
                message.MarkPublished(DateTime.UtcNow);
            }
            catch (Exception ex)
            {
                logger.LogWarning(ex,
                    "Failed to publish outbox message {MessageId} ({EventType})", message.Id, message.EventType);
                message.MarkFailed(ex.Message);
            }

            outboxRepository.Update(message);
        }

        await unitOfWork.SaveChangesAsync(ct);
    }

    private static string ResolveTopic(string eventType) => eventType switch
    {
        nameof(ShipmentStatusChangedIntegrationEvent) => EventTopics.ShipmentStatusChanged,
        _ => throw new InvalidOperationException($"Unknown outbox event type: {eventType}")
    };
}
