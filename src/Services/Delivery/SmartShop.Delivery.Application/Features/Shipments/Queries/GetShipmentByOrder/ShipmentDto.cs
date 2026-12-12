namespace SmartShop.Delivery.Application.Features.Shipments.Queries.GetShipmentByOrder;

public record ShipmentDto(
    Guid Id,
    Guid OrderId,
    string Code,
    string Status,
    Guid? CourierId,
    string RecipientName,
    string RecipientPhone,
    string AddressLine,
    string? WardName,
    string? ProvinceName,
    decimal CodExpected,
    decimal CodCollected,
    int AttemptCount,
    DateTime? DeliveredAt,
    DateTime CreatedAt);
