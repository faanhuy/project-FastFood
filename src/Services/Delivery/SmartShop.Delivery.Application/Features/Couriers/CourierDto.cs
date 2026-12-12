namespace SmartShop.Delivery.Application.Features.Couriers;

public record CourierDto(
    Guid Id,
    Guid UserId,
    IReadOnlyCollection<Guid> StoreIds,
    string Name,
    string Phone,
    string? Vehicle,
    bool IsActive,
    DateTime CreatedAt);
