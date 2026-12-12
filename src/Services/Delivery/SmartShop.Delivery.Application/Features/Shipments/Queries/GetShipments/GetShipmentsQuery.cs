using MediatR;
using SmartShop.Delivery.Application.Common.Models;

namespace SmartShop.Delivery.Application.Features.Shipments.Queries.GetShipments;

/// <summary>
/// Bảng điều phối vận đơn của admin. Status giữ dạng chuỗi thô từ query string
/// (handler parse thành enum), các filter còn lại đã được model binding kiểu sẵn.
/// Unassigned = true chỉ trả đơn chưa gán tài xế.
/// </summary>
public record GetShipmentsQuery(
    string? Status,
    Guid? StoreId,
    DateOnly? Date,
    bool? Unassigned = null,
    int Page = 1,
    int PageSize = 20,
    bool StaleOnly = false,
    int SlaMinutes = 30,
    int NearDeadlineMinutes = 24) : IRequest<PagedResult<ShipmentListItemDto>>;
