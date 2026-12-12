using MediatR;

namespace SmartShop.Delivery.Application.Features.Couriers.Commands.CreateCourier;

public record CreateCourierCommand(
    Guid UserId,
    IReadOnlyList<Guid> StoreIds,
    string Name,
    string Phone,
    string? Vehicle) : IRequest<CourierDto>;
