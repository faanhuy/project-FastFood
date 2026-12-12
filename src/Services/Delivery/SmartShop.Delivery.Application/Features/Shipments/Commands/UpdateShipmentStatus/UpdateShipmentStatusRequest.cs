using SmartShop.Delivery.Domain.Enums;

namespace SmartShop.Delivery.Application.Features.Shipments.Commands.UpdateShipmentStatus;

public record UpdateShipmentStatusRequest(
    ShipmentStatus Status,
    string? Note,
    string? ProofImageUrl,
    decimal? CodCollected,
    double? Latitude,
    double? Longitude,
    Guid? ClientEventId = null);
