using MediatR;

namespace SmartShop.Delivery.Application.Features.Shipments.Queries.GetDispatchSummary;

/// <summary>Số liệu cho banner điều phối: đơn chưa gán, gần hạn, quá hạn và danh sách cảnh báo.</summary>
public record GetDispatchSummaryQuery(
    Guid? StoreId,
    int SlaMinutes,
    int NearDeadlineMinutes
) : IRequest<DispatchSummaryDto>;

public record DispatchAlertDto(
    Guid ShipmentId,
    string Code,
    int WaitingMinutes,
    string Level); // "near" | "overdue"

public record DispatchSummaryDto(
    int UnassignedCount,
    int NearDeadlineCount,
    int OverdueCount,
    int? OldestWaitingMinutes,
    IReadOnlyList<DispatchAlertDto> Alerts);
