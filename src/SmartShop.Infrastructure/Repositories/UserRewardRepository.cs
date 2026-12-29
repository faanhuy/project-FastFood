using Microsoft.EntityFrameworkCore;
using SmartShop.Domain.Entities;
using SmartShop.Domain.Interfaces;
using SmartShop.Infrastructure.Data;

namespace SmartShop.Infrastructure.Repositories;

public class UserRewardRepository(ApplicationDbContext context) : IUserRewardRepository
{
    // ── Điểm danh ────────────────────────────────────────────────────────
    public Task<DailyCheckIn?> GetLatestCheckInAsync(Guid userId, Guid programId, CancellationToken ct = default)
        => context.DailyCheckIns
            .AsNoTracking()
            .Where(c => c.UserId == userId && c.ProgramId == programId)
            .OrderByDescending(c => c.CheckInDate)
            .FirstOrDefaultAsync(ct);

    public Task<DailyCheckIn?> GetCheckInAsync(Guid userId, Guid programId, DateOnly date, CancellationToken ct = default)
        => context.DailyCheckIns
            .AsNoTracking()
            .FirstOrDefaultAsync(c => c.UserId == userId && c.ProgramId == programId && c.CheckInDate == date, ct);

    public async Task AddCheckInAsync(DailyCheckIn checkIn, CancellationToken ct = default)
        => await context.DailyCheckIns.AddAsync(checkIn, ct);

    // ── Vé quay ──────────────────────────────────────────────────────────
    // Vé của chương trình + vé chung (ProgramId null) đều dùng được cho chương trình đó.
    private IQueryable<SpinTicketLot> UsableLots(Guid userId, Guid programId, DateTime now)
        => context.SpinTicketLots.Where(l =>
            l.UserId == userId
            && l.Remaining > 0
            && l.ExpiresAt > now
            && (l.ProgramId == null || l.ProgramId == programId));

    public Task<List<SpinTicketLot>> GetUsableTicketLotsAsync(Guid userId, Guid programId, DateTime now, CancellationToken ct = default)
        => UsableLots(userId, programId, now)
            .OrderBy(l => l.ExpiresAt)
            .ToListAsync(ct);

    public async Task<int> GetAvailableTicketCountAsync(Guid userId, Guid programId, DateTime now, CancellationToken ct = default)
        => await UsableLots(userId, programId, now).SumAsync(l => (int?)l.Remaining, ct) ?? 0;

    public async Task<int> GetTicketsConvertedTodayAsync(Guid userId, Guid programId, DateTime dayStart, DateTime dayEnd, CancellationToken ct = default)
        => await context.SpinTicketLots
            .Where(l => l.UserId == userId
                        && l.ProgramId == programId
                        && l.SourceType == SmartShop.Domain.Enums.SpinTicketSourceType.PointConversion
                        && l.CreatedAt >= dayStart && l.CreatedAt < dayEnd)
            .SumAsync(l => (int?)l.Quantity, ct) ?? 0;

    public async Task AddTicketLotAsync(SpinTicketLot lot, CancellationToken ct = default)
        => await context.SpinTicketLots.AddAsync(lot, ct);

    // ── Lịch sử quay ─────────────────────────────────────────────────────
    public Task<SpinHistory?> GetSpinByRequestIdAsync(Guid userId, string clientRequestId, CancellationToken ct = default)
        => context.SpinHistories
            .AsNoTracking()
            .FirstOrDefaultAsync(h => h.UserId == userId && h.ClientRequestId == clientRequestId, ct);

    public Task<int> CountSpinsTodayAsync(Guid userId, Guid programId, DateTime dayStart, DateTime dayEnd, CancellationToken ct = default)
        => context.SpinHistories
            .CountAsync(h => h.UserId == userId
                             && h.ProgramId == programId
                             && h.CreatedAt >= dayStart && h.CreatedAt < dayEnd, ct);

    public async Task<(List<SpinHistory> Items, int TotalCount)> GetSpinHistoryAsync(
        Guid userId, int page, int pageSize, CancellationToken ct = default)
    {
        var query = context.SpinHistories
            .AsNoTracking()
            .Where(h => h.UserId == userId);

        var totalCount = await query.CountAsync(ct);
        var items = await query
            .OrderByDescending(h => h.CreatedAt)
            .Skip((page - 1) * pageSize)
            .Take(pageSize)
            .ToListAsync(ct);

        return (items, totalCount);
    }

    public async Task AddSpinHistoryAsync(SpinHistory history, CancellationToken ct = default)
        => await context.SpinHistories.AddAsync(history, ct);

    // ── Ví voucher ───────────────────────────────────────────────────────
    public async Task AddUserVoucherAsync(UserVoucher voucher, CancellationToken ct = default)
        => await context.UserVouchers.AddAsync(voucher, ct);

    public async Task<(IEnumerable<UserVoucher> Items, int TotalCount)> GetUserVouchersAsync(
        Guid userId, int page, int pageSize, CancellationToken ct = default)
    {
        var query = context.UserVouchers
            .AsNoTracking()
            .Include(v => v.Coupon)
            .Where(v => v.UserId == userId)
            .OrderByDescending(v => v.CreatedAt);

        var totalCount = await query.CountAsync(ct);
        var items = await query
            .Skip((page - 1) * pageSize)
            .Take(pageSize)
            .ToListAsync(ct);

        return (items, totalCount);
    }

    public Task<UserVoucher?> GetUserVoucherByCouponIdAsync(Guid couponId, CancellationToken ct = default)
        => context.UserVouchers
            .Include(v => v.Coupon)
            .FirstOrDefaultAsync(v => v.CouponId == couponId, ct);
}
