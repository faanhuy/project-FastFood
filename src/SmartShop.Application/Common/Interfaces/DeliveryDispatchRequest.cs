namespace SmartShop.Application.Common.Interfaces;

public sealed record DeliveryDispatchRequest(
    Guid EventId,
    Guid OrderId,
    Guid UserId,
    Guid StoreId,
    string OrderCode,
    decimal CodAmount,
    string RecipientName,
    string RecipientPhone,
    string AddressLine,
    string? WardName,
    string? ProvinceName,
    int ItemCount,
    decimal TotalAmount,
    DateTime OccurredAt);
