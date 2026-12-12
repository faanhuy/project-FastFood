using MediatR;
using SmartShop.Delivery.Application.Common.Interfaces;
using SmartShop.Delivery.Application.Common.Services;
using SmartShop.Delivery.Domain.Common.Exceptions;
using SmartShop.Delivery.Domain.Interfaces;

namespace SmartShop.Delivery.Application.Features.Shipments.Commands.BulkAssignShipments;

public class BulkAssignShipmentsCommandHandler(
    IShipmentRepository shipmentRepository,
    ICourierRepository courierRepository,
    ShipmentAssignmentService assignmentService,
    IUnitOfWork unitOfWork)
    : IRequestHandler<BulkAssignShipmentsCommand, BulkAssignResultDto>
{
    public async Task<BulkAssignResultDto> Handle(
        BulkAssignShipmentsCommand request, CancellationToken ct)
    {
        var ids = request.ShipmentIds.Distinct().ToList();
        if (ids.Count == 0)
            return new BulkAssignResultDto(0, 0, []);

        var courier = await courierRepository.GetByIdAsync(request.CourierId, ct)
            ?? throw new NotFoundException("Courier", request.CourierId);

        var succeeded = 0;
        var errors = new List<BulkAssignErrorDto>();

        foreach (var id in ids)
        {
            var shipment = await shipmentRepository.GetByIdAsync(id, ct);
            if (shipment is null)
            {
                errors.Add(new BulkAssignErrorDto(id, "error.delivery_shipment_not_found"));
                continue;
            }

            try
            {
                await assignmentService.AssignAsync(
                    shipment, courier, "admin", notifyCourier: true, ct);
                succeeded++;
            }
            catch (ConflictException ex)
            {
                errors.Add(new BulkAssignErrorDto(id, ex.MessageKey ?? ex.Message));
            }
            catch (NotFoundException ex)
            {
                errors.Add(new BulkAssignErrorDto(id, ex.Message));
            }
        }

        if (succeeded > 0)
            await unitOfWork.SaveChangesAsync(ct);

        return new BulkAssignResultDto(succeeded, errors.Count, errors);
    }
}
