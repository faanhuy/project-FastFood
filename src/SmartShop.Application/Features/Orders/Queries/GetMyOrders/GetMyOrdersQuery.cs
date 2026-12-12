using MediatR;
using SmartShop.Domain.Enums;
using SmartShop.Domain.Interfaces;

namespace SmartShop.Application.Features.Orders.Queries.GetMyOrders;

/// <summary>
/// Đơn của user hiện tại. Status lọc đúng 1 trạng thái; ActiveOnly loại các
/// trạng thái đã kết thúc (Delivered/Cancelled/Refunded/Returned).
/// </summary>
public record GetMyOrdersQuery(
    Guid UserId,
    int Page = 1,
    int PageSize = 10,
    OrderStatus? Status = null,
    bool ActiveOnly = false) : IRequest<PagedResult<OrderDto>>;
