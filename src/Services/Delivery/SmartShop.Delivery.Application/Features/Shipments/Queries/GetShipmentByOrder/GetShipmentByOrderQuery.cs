using MediatR;

namespace SmartShop.Delivery.Application.Features.Shipments.Queries.GetShipmentByOrder;

public record GetShipmentByOrderQuery(Guid OrderId) : IRequest<ShipmentDto>;
