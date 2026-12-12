using MediatR;
using SmartShop.Delivery.Application.Features.Shipments.Queries.GetShipmentByOrder;

namespace SmartShop.Delivery.Application.Features.Shipments.Queries.GetMyShipmentById;

/// <summary>Chi tiết 1 vận đơn của tài xế đang đăng nhập.</summary>
public record GetMyShipmentByIdQuery(Guid UserId, Guid ShipmentId) : IRequest<ShipmentDto>;
