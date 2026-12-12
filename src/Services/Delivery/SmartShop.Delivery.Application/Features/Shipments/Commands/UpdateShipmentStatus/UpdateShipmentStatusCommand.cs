using MediatR;
using SmartShop.Delivery.Application.Features.Shipments.Queries.GetShipmentByOrder;
using SmartShop.Delivery.Domain.Enums;

namespace SmartShop.Delivery.Application.Features.Shipments.Commands.UpdateShipmentStatus;

public record UpdateShipmentStatusCommand(
    Guid ShipmentId,
    Guid ActorUserId,
    bool IsAdmin,
    ShipmentStatus Status,
    string? Note,
    string? ProofImageUrl,
    decimal? CodCollected,
    double? Latitude,
    double? Longitude,
    Guid? ClientEventId = null) : IRequest<ShipmentDto>;
