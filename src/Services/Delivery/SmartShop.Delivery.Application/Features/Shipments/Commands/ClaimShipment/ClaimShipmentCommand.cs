using MediatR;
using SmartShop.Delivery.Application.Features.Shipments.Queries.GetShipmentByOrder;

namespace SmartShop.Delivery.Application.Features.Shipments.Commands.ClaimShipment;

/// <summary>Tài xế tự nhận 1 đơn chưa gán trong cửa hàng mình phục vụ (chỉ khi còn hạn).</summary>
public record ClaimShipmentCommand(
    Guid UserId,
    Guid ShipmentId,
    int SlaMinutes
) : IRequest<ShipmentDto>;
