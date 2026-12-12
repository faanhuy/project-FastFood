using MediatR;

namespace SmartShop.Delivery.Application.Features.Couriers.Queries.GetCouriers;

public record GetCouriersQuery(Guid? StoreId) : IRequest<List<CourierDto>>;
