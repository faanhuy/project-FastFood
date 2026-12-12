using MediatR;
using SmartShop.Delivery.Application.Features.Shipments.Queries.GetShipmentByOrder;

namespace SmartShop.Delivery.Application.Features.Shipments.Commands.AssignShipment;

public record AssignShipmentCommand(Guid ShipmentId, Guid CourierId) : IRequest<ShipmentDto>;
