using MediatR;

namespace SmartShop.Delivery.Application.Features.Shipments.Queries.GetMyShipmentTracking;

/// <summary>
/// Khách tra cứu vận đơn của đơn mình đặt: mã vận đơn, tài xế, các mốc giao.
/// CustomerUserId lấy từ JWT nên không xem được đơn của người khác.
/// </summary>
public record GetMyShipmentTrackingQuery(Guid OrderId, Guid CustomerUserId)
    : IRequest<ShipmentTrackingDto>;
