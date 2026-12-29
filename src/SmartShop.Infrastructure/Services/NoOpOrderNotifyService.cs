using SmartShop.Application.Common.Interfaces;

namespace SmartShop.Infrastructure.Services;

public sealed class NoOpOrderNotifyService : IOrderNotifyService
{
    public Task NotifyAsync(
        Guid userId,
        string eventType,
        string titleKey,
        string messageKey,
        string? paramsJson,
        Guid? orderId = null,
        string? userEmail = null,
        string? userName = null,
        decimal? amount = null,
        string? paymentMethod = null,
        string? reason = null,
        string? orderNumber = null,
        IReadOnlyList<OrderNotifyItem>? items = null,
        CancellationToken ct = default) => Task.CompletedTask;
}
