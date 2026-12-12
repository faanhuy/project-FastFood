namespace SmartShop.Delivery.Domain.Models;

/// <summary>Một đơn chưa gán đã tới mốc cảnh báo (gần hạn hoặc quá hạn).</summary>
public record DispatchAlertItem(
    Guid ShipmentId,
    string Code,
    int WaitingMinutes,
    string Level); // "near" | "overdue"

/// <summary>Read-model cho banner điều phối của admin (không đụng DB schema).</summary>
public record DispatchSummaryCounts(
    int UnassignedCount,
    int NearDeadlineCount,
    int OverdueCount,
    int? OldestWaitingMinutes,
    IReadOnlyList<DispatchAlertItem> Alerts);
