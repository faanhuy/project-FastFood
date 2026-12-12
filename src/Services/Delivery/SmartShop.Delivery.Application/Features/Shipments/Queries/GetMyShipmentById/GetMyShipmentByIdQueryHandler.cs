using MediatR;
using SmartShop.Delivery.Application.Features.Shipments.Queries.GetShipmentByOrder;
using SmartShop.Delivery.Domain.Common.Exceptions;
using SmartShop.Delivery.Domain.Interfaces;

namespace SmartShop.Delivery.Application.Features.Shipments.Queries.GetMyShipmentById;

public class GetMyShipmentByIdQueryHandler(
    IShipmentRepository shipmentRepository,
    ICourierRepository courierRepository)
    : IRequestHandler<GetMyShipmentByIdQuery, ShipmentDto>
{
    public async Task<ShipmentDto> Handle(GetMyShipmentByIdQuery request, CancellationToken ct)
    {
        var courier = await courierRepository.GetByUserIdAsync(request.UserId, ct)
            ?? throw new NotFoundException("Courier", request.UserId);

        var shipment = await shipmentRepository.GetByIdAsync(request.ShipmentId, ct);

        // Không phải đơn của tài xế này → 404, không lộ sự tồn tại đơn của người khác.
        if (shipment is null || shipment.CourierId != courier.Id)
            throw new NotFoundException("Shipment", request.ShipmentId);

        return ShipmentDtoMapper.ToDto(shipment);
    }
}
