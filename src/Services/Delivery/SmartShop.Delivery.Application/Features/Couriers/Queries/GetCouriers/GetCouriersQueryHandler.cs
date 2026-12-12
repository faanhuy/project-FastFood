using MediatR;
using SmartShop.Delivery.Domain.Interfaces;

namespace SmartShop.Delivery.Application.Features.Couriers.Queries.GetCouriers;

public class GetCouriersQueryHandler(ICourierRepository courierRepository)
    : IRequestHandler<GetCouriersQuery, List<CourierDto>>
{
    public async Task<List<CourierDto>> Handle(GetCouriersQuery request, CancellationToken ct)
    {
        var couriers = await courierRepository.GetByStoreAsync(request.StoreId, ct);

        return couriers.Select(CourierDtoMapper.ToDto).ToList();
    }
}
