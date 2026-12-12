using MediatR;
using SmartShop.Delivery.Application.Common.Interfaces;
using SmartShop.Delivery.Application.Common.Services;
using SmartShop.Delivery.Application.Features.Shipments.Queries.GetShipmentByOrder;
using SmartShop.Delivery.Domain.Common.Exceptions;
using SmartShop.Delivery.Domain.Interfaces;

namespace SmartShop.Delivery.Application.Features.Shipments.Commands.AssignShipment;

public class AssignShipmentCommandHandler(
    IShipmentRepository shipmentRepository,
    ICourierRepository courierRepository,
    ShipmentAssignmentService assignmentService,
    IUnitOfWork unitOfWork)
    : IRequestHandler<AssignShipmentCommand, ShipmentDto>
{
    public async Task<ShipmentDto> Handle(AssignShipmentCommand request, CancellationToken ct)
    {
        var shipment = await shipmentRepository.GetByIdAsync(request.ShipmentId, ct)
            ?? throw new NotFoundException("Shipment", request.ShipmentId);

        var courier = await courierRepository.GetByIdAsync(request.CourierId, ct)
            ?? throw new NotFoundException("Courier", request.CourierId);

        await assignmentService.AssignAsync(shipment, courier, "admin", notifyCourier: true, ct);
        await unitOfWork.SaveChangesAsync(ct);

        return ShipmentDtoMapper.ToDto(shipment);
    }
}
