using MediatR;
using SmartShop.Contracts.Events;

namespace SmartShop.Application.Features.Orders.Commands.ApplyShipmentStatus;

/// <summary>
/// Áp trạng thái shipment (Delivery phát qua Kafka) lên đơn hàng ở Core.
/// </summary>
public record ApplyShipmentStatusCommand(ShipmentStatusChangedIntegrationEvent Event) : IRequest;
