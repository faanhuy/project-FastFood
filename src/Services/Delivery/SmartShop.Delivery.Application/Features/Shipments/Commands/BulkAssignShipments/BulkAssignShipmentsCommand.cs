using MediatR;

namespace SmartShop.Delivery.Application.Features.Shipments.Commands.BulkAssignShipments;

public record BulkAssignShipmentsCommand(
    IReadOnlyCollection<Guid> ShipmentIds,
    Guid CourierId
) : IRequest<BulkAssignResultDto>;

public record BulkAssignErrorDto(Guid ShipmentId, string Message);

public record BulkAssignResultDto(
    int Succeeded,
    int Failed,
    IReadOnlyList<BulkAssignErrorDto> Errors);
