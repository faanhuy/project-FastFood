using SmartShop.Delivery.Domain.Entities;
using SmartShop.Delivery.Domain.Enums;
using SmartShop.Delivery.Domain.Models;

namespace SmartShop.Delivery.Domain.Interfaces;

public interface IShipmentRepository
{
    Task<Shipment?> GetByOrderIdAsync(Guid orderId, CancellationToken ct = default);

    // Tracking (không AsNoTracking) vì command sửa trạng thái entity rồi SaveChanges.
    Task<Shipment?> GetByIdAsync(Guid id, CancellationToken ct = default);
    Task AddAsync(Shipment shipment, CancellationToken ct = default);

    // Bảng điều phối admin: lọc + phân trang ở DB, trả kèm tổng số dòng cùng filter.
    Task<(List<Shipment> Items, int TotalCount)> SearchAsync(
        ShipmentSearchFilter filter,
        CancellationToken ct = default);

    // Driver app: đơn được gán cho 1 tài xế, lọc theo trạng thái + phân trang.
    // activeOnly = true chỉ lấy đơn còn việc (Assigned/PickedUp/OutForDelivery).
    Task<(List<Shipment> Items, int TotalCount)> SearchByCourierAsync(
        Guid courierId,
        ShipmentStatus? status,
        bool activeOnly,
        int skip,
        int take,
        CancellationToken ct = default);

    // Tổng hợp COD: mỗi tài xế tổng COD đã thu của các đơn giao xong trong ngày.
    Task<List<CodCollectedByCourier>> GetCodCollectedByCourierAsync(
        DateOnly date,
        CancellationToken ct = default);

    // ── Điều phối: SLA, auto-assign, claim ────────────────────────────────
    // Đơn chưa gán đã chờ quá SLA, cũ nhất trước (job auto-assign xử lý).
    Task<List<Shipment>> GetStaleUnassignedAsync(
        DateTime cutoff, int take, CancellationToken ct = default);

    // Đơn còn hạn tài xế có thể tự nhận (Pending, chưa gán, thuộc store tài xế phục vụ).
    Task<(List<Shipment> Items, int TotalCount)> SearchAvailableForCourierAsync(
        IReadOnlyCollection<Guid> storeIds,
        DateTime createdAfter,
        int skip,
        int take,
        CancellationToken ct = default);

    // Số đơn còn việc của 1 tài xế (Assigned/PickedUp/OutForDelivery) để cân tải auto-assign.
    Task<int> CountActiveByCourierAsync(Guid courierId, CancellationToken ct = default);

    // Số liệu banner điều phối: chưa gán, gần hạn, quá hạn, đơn chờ lâu nhất.
    Task<DispatchSummaryCounts> GetDispatchSummaryAsync(
        DateTime now,
        int slaMinutes,
        int nearDeadlineMinutes,
        Guid? storeId,
        int alertLimit,
        CancellationToken ct = default);
}
