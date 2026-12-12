using MediatR;
using SmartShop.Delivery.Domain.Common.Exceptions;
using SmartShop.Delivery.Domain.Interfaces;

namespace SmartShop.Delivery.Application.Features.Shipments.Queries.GetMyShipmentTracking;

public class GetMyShipmentTrackingQueryHandler(
    IShipmentRepository shipmentRepository,
    ICourierRepository courierRepository,
    IShipmentEventRepository shipmentEventRepository)
    : IRequestHandler<GetMyShipmentTrackingQuery, ShipmentTrackingDto>
{
    public async Task<ShipmentTrackingDto> Handle(
        GetMyShipmentTrackingQuery request, CancellationToken ct)
    {
        var shipment = await shipmentRepository.GetByOrderIdAsync(request.OrderId, ct)
            ?? throw new NotFoundException("Shipment", request.OrderId);

        // Không phải đơn của khách này → 404, không lộ sự tồn tại đơn của người khác.
        // Shipment cũ chưa có CustomerUserId cũng rơi vào đây (admin vẫn xem được).
        if (shipment.CustomerUserId != request.CustomerUserId)
            throw new NotFoundException("Shipment", request.OrderId);

        var courier = shipment.CourierId is Guid courierId
            ? await courierRepository.GetByIdAsync(courierId, ct)
            : null;

        var events = await shipmentEventRepository.GetByShipmentIdAsync(shipment.Id, ct);

        return new ShipmentTrackingDto(
            shipment.Code,
            shipment.Status.ToString(),
            courier?.Name,
            courier?.Phone,
            shipment.AttemptCount,
            shipment.DeliveredAt,
            shipment.ProofImageUrl,
            shipment.CreatedAt,
            events
                .OrderBy(e => e.OccurredAt)
                .Select(e => new ShipmentTrackingEventDto(
                    e.FromStatus.ToString(),
                    e.ToStatus.ToString(),
                    e.OccurredAt,
                    e.Note))
                .ToList());
    }
}
