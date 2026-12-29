using System.Text.Json;
using SmartShop.Contracts.Events;
using SmartShop.Delivery.Domain.Entities;
using SmartShop.Delivery.Domain.Enums;
using SmartShop.Delivery.Domain.Interfaces;

namespace SmartShop.Delivery.Application.Common.Services;

/// <summary>
/// Nơi DUY NHẤT ghi ShipmentEvent + outbox khi shipment đổi trạng thái.
/// Gọi sau khi state machine đã đổi thành công và trước SaveChanges để cả 3 thứ
/// (Shipment, ShipmentEvent, OutboxMessage) nằm trong cùng một transaction.
/// </summary>
public class ShipmentStatusChangeRecorder(
    IShipmentEventRepository shipmentEventRepository,
    IOutboxRepository outboxRepository)
{
    public async Task<ShipmentStatusChangedIntegrationEvent> RecordAsync(
        Shipment shipment,
        ShipmentStatus from,
        string actor,
        string? note,
        double? latitude,
        double? longitude,
        Guid? clientEventId,
        CancellationToken ct)
    {
        var evt = ShipmentEvent.Create(
            shipment.Id, from, shipment.Status, actor, note, latitude, longitude, clientEventId);

        await shipmentEventRepository.AddAsync(evt, ct);

        var integrationEvent = new ShipmentStatusChangedIntegrationEvent(
            Guid.NewGuid(),
            shipment.Id,
            shipment.OrderId,
            shipment.Code,
            from.ToString(),
            shipment.Status.ToString(),
            shipment.AttemptCount,
            shipment.CodExpected,
            shipment.CodCollected,
            shipment.FailureReason,
            shipment.ProofImageUrl,
            DateTime.UtcNow);

        // AggregateKey = OrderId: giữ thứ tự event của cùng đơn trên cùng partition Kafka.
        // Serialize mặc định (PascalCase) theo contract với consumer.
        var outbox = OutboxMessage.Create(
            nameof(ShipmentStatusChangedIntegrationEvent),
            shipment.OrderId.ToString(),
            JsonSerializer.Serialize(integrationEvent),
            DateTime.UtcNow);

        await outboxRepository.AddAsync(outbox, ct);
        return integrationEvent;
    }
}
