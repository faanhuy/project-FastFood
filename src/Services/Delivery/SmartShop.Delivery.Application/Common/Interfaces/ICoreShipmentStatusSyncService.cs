using SmartShop.Contracts.Events;

namespace SmartShop.Delivery.Application.Common.Interfaces;

/// <summary>
/// Gọi Core để sync trạng thái shipment khi Kafka tắt (cloud free).
/// Side effect: swallow lỗi, log, không làm fail luồng cập nhật shipment.
/// </summary>
public interface ICoreShipmentStatusSyncService
{
    Task SyncAsync(ShipmentStatusChangedIntegrationEvent evt, CancellationToken ct = default);
}
