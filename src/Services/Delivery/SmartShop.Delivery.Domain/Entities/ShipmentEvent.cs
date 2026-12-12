using SmartShop.Delivery.Domain.Common;
using SmartShop.Delivery.Domain.Enums;

namespace SmartShop.Delivery.Domain.Entities;

/// <summary>
/// Lịch sử đổi trạng thái của shipment (timeline). Chỉ được ghi qua ShipmentStatusChangeRecorder,
/// cùng transaction với thay đổi Shipment và outbox.
/// </summary>
public class ShipmentEvent : BaseEntity
{
    private ShipmentEvent() { }

    public Guid ShipmentId { get; private set; }
    public ShipmentStatus FromStatus { get; private set; }
    public ShipmentStatus ToStatus { get; private set; }
    public string Actor { get; private set; } = string.Empty;
    public string? Note { get; private set; }
    public double? Latitude { get; private set; }
    public double? Longitude { get; private set; }
    public DateTime OccurredAt { get; private set; }

    /// <summary>
    /// Id do client sinh ra cho mỗi hành động (offline queue gửi lại). Unique khi khác null
    /// để retry không ghi trùng event.
    /// </summary>
    public Guid? ClientEventId { get; private set; }

    public static ShipmentEvent Create(
        Guid shipmentId,
        ShipmentStatus fromStatus,
        ShipmentStatus toStatus,
        string actor,
        string? note,
        double? latitude,
        double? longitude,
        Guid? clientEventId = null)
    {
        if (shipmentId == Guid.Empty)
            throw new ArgumentException("ShipmentId is required.", nameof(shipmentId));
        ArgumentException.ThrowIfNullOrWhiteSpace(actor);

        return new ShipmentEvent
        {
            ShipmentId = shipmentId,
            FromStatus = fromStatus,
            ToStatus = toStatus,
            Actor = actor,
            Note = note,
            Latitude = latitude,
            Longitude = longitude,
            ClientEventId = clientEventId,
            OccurredAt = DateTime.UtcNow      // UTC: Npgsql timestamptz bắt buộc Kind=Utc
        };
    }
}
