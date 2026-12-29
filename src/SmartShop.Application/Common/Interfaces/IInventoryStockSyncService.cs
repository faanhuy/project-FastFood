using SmartShop.Domain.Interfaces;

namespace SmartShop.Application.Common.Interfaces;

/// <summary>
/// Đồng bộ tồn kho trực tiếp lên Inventory Service qua HTTP (fallback khi Kafka tắt).
/// Gọi là side effect: swallow lỗi, log, không làm thất bại luồng nghiệp vụ chính.
/// </summary>
public interface IInventoryStockSyncService
{
    /// <summary>
    /// Gửi danh sách tồn kho tuyệt đối lên Inventory Service.
    /// </summary>
    /// <param name="lines">Danh sách dòng tồn kho cần sync.</param>
    /// <param name="ct">Cancellation token.</param>
    Task SyncAsync(IReadOnlyList<StoreStockSyncLine> lines, CancellationToken ct = default);
}
