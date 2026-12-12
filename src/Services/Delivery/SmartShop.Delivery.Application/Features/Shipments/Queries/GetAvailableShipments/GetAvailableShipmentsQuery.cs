using MediatR;
using SmartShop.Delivery.Application.Common.Models;

namespace SmartShop.Delivery.Application.Features.Shipments.Queries.GetAvailableShipments;

/// <summary>
/// Danh sách đơn tài xế có thể tự nhận: Pending, chưa gán, thuộc store tài xế phục vụ và còn hạn SLA.
/// </summary>
public record GetAvailableShipmentsQuery(
    Guid UserId,
    int SlaMinutes,
    int Page = 1,
    int PageSize = 20
) : IRequest<PagedResult<AvailableShipmentDto>>;

public record AvailableShipmentDto(
    Guid Id,
    Guid StoreId,
    string Code,
    string RecipientName,
    string RecipientPhone,
    string AddressLine,
    string? WardName,
    string? ProvinceName,
    decimal CodExpected,
    DateTime CreatedAt,
    int RemainingMinutes);
