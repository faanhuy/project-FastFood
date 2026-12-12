using MediatR;
using SmartShop.Delivery.Application.Common.Models;
using SmartShop.Delivery.Application.Features.Shipments.Queries.GetShipments;

namespace SmartShop.Delivery.Application.Features.Shipments.Queries.GetMyShipments;

/// <summary>Danh sách vận đơn được gán cho tài xế đang đăng nhập.</summary>
public record GetMyShipmentsQuery(
    Guid UserId,
    string? Status,
    bool? Active = null,
    int Page = 1,
    int PageSize = 20) : IRequest<PagedResult<ShipmentListItemDto>>;
