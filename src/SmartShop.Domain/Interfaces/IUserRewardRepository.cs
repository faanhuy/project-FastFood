using SmartShop.Domain.Entities;

namespace SmartShop.Domain.Interfaces;

/// <summary>
/// Dữ liệu phát sinh của khách: điểm danh, vé quay, lịch sử quay, ví voucher.
/// </summary>
public interface IUserRewardRepository
{
    // ── Điểm danh ────────────────────────────────────────────────────────
    Task<DailyCheckIn?> GetLatestCheckInAsync(Guid userId, Guid programId, CancellationToken ct = default);
    Task<DailyCheckIn?> GetCheckInAsync(Guid userId, Guid programId, DateOnly date, CancellationToken ct = default);
    Task AddCheckInAsync(DailyCheckIn checkIn, CancellationToken ct = default);

    // ── Vé quay ──────────────────────────────────────────────────────────
    /// <summary>Các lô vé còn hạn và còn số lượng của chương trình (gồm vé chung), hạn gần nhất trước.</summary>
    Task<List<SpinTicketLot>> GetUsableTicketLotsAsync(Guid userId, Guid programId, DateTime now, CancellationToken ct = default);
    Task<int> GetAvailableTicketCountAsync(Guid userId, Guid programId, DateTime now, CancellationToken ct = default);
    Task<int> GetTicketsConvertedTodayAsync(Guid userId, Guid programId, DateTime dayStart, DateTime dayEnd, CancellationToken ct = default);
    Task AddTicketLotAsync(SpinTicketLot lot, CancellationToken ct = default);

    // ── Lịch sử quay ─────────────────────────────────────────────────────
    Task<SpinHistory?> GetSpinByRequestIdAsync(Guid userId, string clientRequestId, CancellationToken ct = default);
    Task<int> CountSpinsTodayAsync(Guid userId, Guid programId, DateTime dayStart, DateTime dayEnd, CancellationToken ct = default);
    Task<(List<SpinHistory> Items, int TotalCount)> GetSpinHistoryAsync(
        Guid userId, int page, int pageSize, CancellationToken ct = default);
    Task AddSpinHistoryAsync(SpinHistory history, CancellationToken ct = default);

    // ── Ví voucher ───────────────────────────────────────────────────────
    Task AddUserVoucherAsync(UserVoucher voucher, CancellationToken ct = default);
    Task<(IEnumerable<UserVoucher> Items, int TotalCount)> GetUserVouchersAsync(
        Guid userId, int page, int pageSize, CancellationToken ct = default);
    Task<UserVoucher?> GetUserVoucherByCouponIdAsync(Guid couponId, CancellationToken ct = default);
}
