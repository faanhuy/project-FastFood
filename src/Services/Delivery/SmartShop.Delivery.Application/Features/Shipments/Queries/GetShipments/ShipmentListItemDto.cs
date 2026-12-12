namespace SmartShop.Delivery.Application.Features.Shipments.Queries.GetShipments;

/// <summary>Một dòng trong bảng điều phối vận đơn của admin.</summary>
public record ShipmentListItemDto(
    Guid Id,
    Guid OrderId,
    Guid StoreId,
    string Code,
    string Status,
    Guid? CourierId,
    string? CourierName,
    string RecipientName,
    string RecipientPhone,
    string AddressLine,
    string? WardName,
    string? ProvinceName,
    decimal CodExpected,
    decimal CodCollected,
    DateTime CreatedAt,
    int WaitingMinutes = 0,
    bool IsNearDeadline = false,
    bool IsOverdue = false);
