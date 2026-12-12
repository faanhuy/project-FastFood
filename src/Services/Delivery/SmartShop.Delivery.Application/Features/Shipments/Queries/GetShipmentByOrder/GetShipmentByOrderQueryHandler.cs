using MediatR;
using SmartShop.Delivery.Domain.Common.Exceptions;
using SmartShop.Delivery.Domain.Interfaces;

namespace SmartShop.Delivery.Application.Features.Shipments.Queries.GetShipmentByOrder;

public class GetShipmentByOrderQueryHandler(IShipmentRepository shipmentRepository)
    : IRequestHandler<GetShipmentByOrderQuery, ShipmentDto>
{
    public async Task<ShipmentDto> Handle(GetShipmentByOrderQuery request, CancellationToken ct)
    {
        var shipment = await shipmentRepository.GetByOrderIdAsync(request.OrderId, ct)
            ?? throw new NotFoundException("Shipment", request.OrderId);

        return ShipmentDtoMapper.ToDto(shipment);
    }
}
