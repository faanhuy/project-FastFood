using Microsoft.EntityFrameworkCore;
using SmartShop.Domain.Entities;
using SmartShop.Domain.Interfaces;
using SmartShop.Infrastructure.Data;

namespace SmartShop.Infrastructure.Repositories;

public class LoyaltyProgramRepository(ApplicationDbContext context) : ILoyaltyProgramRepository
{
    // ── Điểm danh ────────────────────────────────────────────────────────
    public Task<List<CheckInProgram>> GetCheckInProgramsAsync(CancellationToken ct = default)
        => context.CheckInPrograms
            .AsNoTracking()
            .Include(p => p.Rewards)
            .OrderByDescending(p => p.CreatedAt)
            .ToListAsync(ct);

    public Task<CheckInProgram?> GetCheckInProgramByIdAsync(Guid id, CancellationToken ct = default)
        => context.CheckInPrograms
            .Include(p => p.Rewards)
            .FirstOrDefaultAsync(p => p.Id == id, ct);

    public Task<CheckInProgram?> GetEffectiveCheckInProgramAsync(DateTime at, CancellationToken ct = default)
        => context.CheckInPrograms
            .AsNoTracking()
            .Include(p => p.Rewards)
            .Where(p => p.IsActive && p.StartAt <= at && at <= p.EndAt)
            .OrderByDescending(p => p.StartAt)
            .FirstOrDefaultAsync(ct);

    public async Task AddCheckInProgramAsync(CheckInProgram program, CancellationToken ct = default)
        => await context.CheckInPrograms.AddAsync(program, ct);

    // Entity đang được tracking từ GetById; chỉ đánh dấu root, children do DetectChanges xử lý.
    public void UpdateCheckInProgram(CheckInProgram program)
        => context.Entry(program).State = EntityState.Modified;

    public void RemoveCheckInProgram(CheckInProgram program)
        => context.CheckInPrograms.Remove(program);

    public void RemoveCheckInRewards(IEnumerable<CheckInDayReward> rewards)
        => context.CheckInDayRewards.RemoveRange(rewards);

    // Phải Add tường minh: entity con mới đã có Id nên nếu để EF tự phát hiện qua
    // navigation sẽ bị xếp vào Modified → UPDATE 0 row → concurrency 409.
    public async Task AddCheckInRewardsAsync(IEnumerable<CheckInDayReward> rewards, CancellationToken ct = default)
        => await context.CheckInDayRewards.AddRangeAsync(rewards, ct);

    // ── Vòng quay ────────────────────────────────────────────────────────
    public Task<List<SpinProgram>> GetSpinProgramsAsync(CancellationToken ct = default)
        => context.SpinPrograms
            .AsNoTracking()
            .Include(p => p.Prizes)
            .OrderByDescending(p => p.CreatedAt)
            .ToListAsync(ct);

    public Task<SpinProgram?> GetSpinProgramByIdAsync(Guid id, CancellationToken ct = default)
        => context.SpinPrograms
            .Include(p => p.Prizes)
            .FirstOrDefaultAsync(p => p.Id == id, ct);

    public Task<SpinProgram?> GetEffectiveSpinProgramAsync(DateTime at, CancellationToken ct = default)
        => context.SpinPrograms
            .AsNoTracking()
            .Include(p => p.Prizes)
            .Where(p => p.IsActive && p.StartAt <= at && at <= p.EndAt)
            .OrderByDescending(p => p.StartAt)
            .FirstOrDefaultAsync(ct);

    public Task<List<SpinProgram>> GetEffectiveSpinProgramsAsync(DateTime at, CancellationToken ct = default)
        => context.SpinPrograms
            .AsNoTracking()
            .Include(p => p.Prizes)
            .Where(p => p.IsActive && p.StartAt <= at && at <= p.EndAt)
            .OrderByDescending(p => p.StartAt)
            .ThenByDescending(p => p.CreatedAt)
            .ToListAsync(ct);

    public Task<Dictionary<Guid, string>> GetSpinProgramNamesAsync(
        IReadOnlyCollection<Guid> ids, CancellationToken ct = default)
        => context.SpinPrograms
            .AsNoTracking()
            .Where(p => ids.Contains(p.Id))
            .ToDictionaryAsync(p => p.Id, p => p.Name, ct);

    public async Task AddSpinProgramAsync(SpinProgram program, CancellationToken ct = default)
        => await context.SpinPrograms.AddAsync(program, ct);

    public void UpdateSpinProgram(SpinProgram program)
        => context.Entry(program).State = EntityState.Modified;

    public void RemoveSpinProgram(SpinProgram program)
        => context.SpinPrograms.Remove(program);

    public void RemoveSpinPrizes(IEnumerable<SpinPrize> prizes)
        => context.SpinPrizes.RemoveRange(prizes);

    public async Task AddSpinPrizesAsync(IEnumerable<SpinPrize> prizes, CancellationToken ct = default)
        => await context.SpinPrizes.AddRangeAsync(prizes, ct);

    // ── Hạng thành viên ──────────────────────────────────────────────────
    public Task<List<MembershipProgram>> GetMembershipProgramsAsync(CancellationToken ct = default)
        => context.MembershipPrograms
            .AsNoTracking()
            .Include(p => p.Tiers)
            .OrderByDescending(p => p.CreatedAt)
            .ToListAsync(ct);

    public Task<MembershipProgram?> GetMembershipProgramByIdAsync(Guid id, CancellationToken ct = default)
        => context.MembershipPrograms
            .Include(p => p.Tiers)
            .FirstOrDefaultAsync(p => p.Id == id, ct);

    public Task<MembershipProgram?> GetEffectiveMembershipProgramAsync(DateTime at, CancellationToken ct = default)
        => context.MembershipPrograms
            .AsNoTracking()
            .Include(p => p.Tiers)
            .Where(p => p.IsActive
                        && (!p.StartAt.HasValue || p.StartAt <= at)
                        && (!p.EndAt.HasValue || at <= p.EndAt))
            .OrderByDescending(p => p.CreatedAt)
            .FirstOrDefaultAsync(ct);

    public async Task AddMembershipProgramAsync(MembershipProgram program, CancellationToken ct = default)
        => await context.MembershipPrograms.AddAsync(program, ct);

    public void UpdateMembershipProgram(MembershipProgram program)
        => context.Entry(program).State = EntityState.Modified;

    public void RemoveMembershipProgram(MembershipProgram program)
        => context.MembershipPrograms.Remove(program);

    public void RemoveMembershipTiers(IEnumerable<MembershipTier> tiers)
        => context.MembershipTiers.RemoveRange(tiers);

    public async Task AddMembershipTiersAsync(IEnumerable<MembershipTier> tiers, CancellationToken ct = default)
        => await context.MembershipTiers.AddRangeAsync(tiers, ct);

    public Task<MembershipTier?> GetMembershipTierByIdAsync(Guid id, CancellationToken ct = default)
        => context.MembershipTiers.AsNoTracking().FirstOrDefaultAsync(t => t.Id == id, ct);

    // ── Voucher template ────────────────────────────────────────────────
    public Task<List<VoucherTemplate>> GetVoucherTemplatesAsync(CancellationToken ct = default)
        => context.VoucherTemplates.AsNoTracking().OrderByDescending(t => t.CreatedAt).ToListAsync(ct);

    public Task<VoucherTemplate?> GetVoucherTemplateByIdAsync(Guid id, CancellationToken ct = default)
        => context.VoucherTemplates.FirstOrDefaultAsync(t => t.Id == id, ct);

    public async Task AddVoucherTemplateAsync(VoucherTemplate template, CancellationToken ct = default)
        => await context.VoucherTemplates.AddAsync(template, ct);

    public void UpdateVoucherTemplate(VoucherTemplate template)
        => context.Entry(template).State = EntityState.Modified;

    public void RemoveVoucherTemplate(VoucherTemplate template)
        => context.VoucherTemplates.Remove(template);
}
