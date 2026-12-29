using MediatR;
using SmartShop.Delivery.Application.Common.Interfaces;
using SmartShop.Delivery.Application.Common.Services;
using SmartShop.Delivery.Application.Features.Shipments.Queries.GetShipmentByOrder;
using SmartShop.Delivery.Domain.Common.Exceptions;
using SmartShop.Delivery.Domain.Enums;
using SmartShop.Delivery.Domain.Interfaces;

namespace SmartShop.Delivery.Application.Features.Shipments.Commands.ClaimShipment;

public class ClaimShipmentCommandHandler(
    IShipmentRepository shipmentRepository,
    ICourierRepository courierRepository,
    ShipmentAssignmentService assignmentService,
    ICoreShipmentStatusSyncService coreShipmentStatusSyncService,
    IUnitOfWork unitOfWork)
    : IRequestHandler<ClaimShipmentCommand, ShipmentDto>
{
    public async Task<ShipmentDto> Handle(ClaimShipmentCommand request, CancellationToken ct)
    {
        var courier = await courierRepository.GetByUserIdAsync(request.UserId, ct)
            ?? throw new NotFoundException("Courier", request.UserId);

        var shipment = await shipmentRepository.GetByIdAsync(request.ShipmentId, ct)
            ?? throw new NotFoundException("Shipment", request.ShipmentId);

        // Kiểm tra lại ngay tại thời điểm claim: đơn có thể vừa bị admin/auto-assign/tài xế khác nhận.
        if (shipment.Status != ShipmentStatus.Pending || shipment.CourierId is not null)
            throw new ConflictException("error.delivery_shipment_taken", null);

        if (shipment.CreatedAt <= DateTime.UtcNow.AddMinutes(-request.SlaMinutes))
            throw new ConflictException("error.delivery_shipment_expired", null);

        var statusChangedEvent = await assignmentService.AssignAsync(
            shipment, courier, courier.Name, notifyCourier: false, ct);

        try
        {
            await unitOfWork.SaveChangesAsync(ct);
        }
        catch (ConcurrencyException)
        {
            throw new ConflictException("error.delivery_shipment_taken", null);
        }

        await coreShipmentStatusSyncService.SyncAsync(statusChangedEvent, ct);

        return ShipmentDtoMapper.ToDto(shipment);
    }
}
