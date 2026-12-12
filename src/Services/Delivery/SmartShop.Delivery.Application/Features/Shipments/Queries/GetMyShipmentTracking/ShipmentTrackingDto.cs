namespace SmartShop.Delivery.Application.Features.Shipments.Queries.GetMyShipmentTracking;

public record ShipmentTrackingEventDto(
    string FromStatus,
    string ToStatus,
    DateTime OccurredAt,
    string? Note);

/// <summary>
/// Thông tin an toàn cho khách: không có COD, không có địa chỉ/SĐT người nhận
/// (khách đã biết đơn của mình) và không có id nội bộ.
/// </summary>
public record ShipmentTrackingDto(
    string Code,
    string Status,
    string? CourierName,
    string? CourierPhone,
    int AttemptCount,
    DateTime? DeliveredAt,
    string? ProofImageUrl,
    DateTime CreatedAt,
    IReadOnlyList<ShipmentTrackingEventDto> Events);
