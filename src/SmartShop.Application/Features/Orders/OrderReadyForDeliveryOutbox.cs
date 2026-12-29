using System.Text.Json;
using SmartShop.Contracts.Events;
using SmartShop.Domain.Entities;
using SmartShop.Domain.Interfaces;

namespace SmartShop.Application.Features.Orders;

/// <summary>
/// Ghi outbox <see cref="OrderReadyForDeliveryIntegrationEvent"/> để Delivery tạo vận đơn.
/// Delivery idempotent (inbox theo EventId + unique index OrderId) nên phát lặp không tạo shipment trùng.
/// </summary>
internal static class OrderReadyForDeliveryOutbox
{
    internal static async Task<OrderReadyForDeliveryIntegrationEvent> EnqueueAsync(
        IOutboxRepository outboxRepository,
        Order order,
        Guid storeId,
        decimal codAmount,
        string? wardName,
        string? provinceName,
        CancellationToken ct)
    {
        var readyForDeliveryEvent = new OrderReadyForDeliveryIntegrationEvent(
            EventId: Guid.NewGuid(),
            OrderId: order.Id,
            UserId: order.UserId,
            StoreId: storeId,
            // Mã đơn ngắn 8 ký tự khớp cách admin UI và các handler Returns/SignalR hiển thị.
            OrderCode: order.Id.ToString()[..8].ToUpper(),
            CodAmount: codAmount,
            RecipientName: order.RecipientName ?? string.Empty,
            RecipientPhone: order.RecipientPhone ?? string.Empty,
            AddressLine: order.ShippingStreet ?? string.Empty,
            WardName: wardName,
            ProvinceName: provinceName,
            ItemCount: order.Items.Sum(i => i.Quantity),
            TotalAmount: order.TotalAmount,
            OccurredAt: DateTime.UtcNow);

        await outboxRepository.AddAsync(
            OutboxMessage.Create(
                nameof(OrderReadyForDeliveryIntegrationEvent),
                order.Id.ToString(),
                JsonSerializer.Serialize(readyForDeliveryEvent),
                DateTime.UtcNow),
            ct);

        return readyForDeliveryEvent;
    }
}
