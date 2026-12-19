using SmartShop.Domain.Entities;

namespace SmartShop.Domain.Interfaces;

/// <summary>
/// Truy cập cấu hình các chương trình loyalty: điểm danh, vòng quay, hạng thành viên,
/// voucher template. Mỗi aggregate nạp kèm danh sách con khi cần.
/// </summary>
public interface ILoyaltyProgramRepository
{
    // ── Điểm danh ────────────────────────────────────────────────────────
    Task<List<CheckInProgram>> GetCheckInProgramsAsync(CancellationToken ct = default);
    Task<CheckInProgram?> GetCheckInProgramByIdAsync(Guid id, CancellationToken ct = default);
    Task<CheckInProgram?> GetEffectiveCheckInProgramAsync(DateTime at, CancellationToken ct = default);
    Task AddCheckInProgramAsync(CheckInProgram program, CancellationToken ct = default);
    void UpdateCheckInProgram(CheckInProgram program);
    void RemoveCheckInProgram(CheckInProgram program);
    void RemoveCheckInRewards(IEnumerable<CheckInDayReward> rewards);
    Task AddCheckInRewardsAsync(IEnumerable<CheckInDayReward> rewards, CancellationToken ct = default);

    // ── Vòng quay ────────────────────────────────────────────────────────
    Task<List<SpinProgram>> GetSpinProgramsAsync(CancellationToken ct = default);
    Task<SpinProgram?> GetSpinProgramByIdAsync(Guid id, CancellationToken ct = default);
    Task<SpinProgram?> GetEffectiveSpinProgramAsync(DateTime at, CancellationToken ct = default);
    /// <summary>Tất cả chương trình đang chạy, mới nhất trước.</summary>
    Task<List<SpinProgram>> GetEffectiveSpinProgramsAsync(DateTime at, CancellationToken ct = default);
    /// <summary>Id → tên chương trình, dùng để hiển thị lịch sử quay.</summary>
    Task<Dictionary<Guid, string>> GetSpinProgramNamesAsync(
        IReadOnlyCollection<Guid> ids, CancellationToken ct = default);
    Task AddSpinProgramAsync(SpinProgram program, CancellationToken ct = default);
    void UpdateSpinProgram(SpinProgram program);
    void RemoveSpinProgram(SpinProgram program);
    void RemoveSpinPrizes(IEnumerable<SpinPrize> prizes);
    Task AddSpinPrizesAsync(IEnumerable<SpinPrize> prizes, CancellationToken ct = default);

    // ── Hạng thành viên ──────────────────────────────────────────────────
    Task<List<MembershipProgram>> GetMembershipProgramsAsync(CancellationToken ct = default);
    Task<MembershipProgram?> GetMembershipProgramByIdAsync(Guid id, CancellationToken ct = default);
    Task<MembershipProgram?> GetEffectiveMembershipProgramAsync(DateTime at, CancellationToken ct = default);
    Task AddMembershipProgramAsync(MembershipProgram program, CancellationToken ct = default);
    void UpdateMembershipProgram(MembershipProgram program);
    void RemoveMembershipProgram(MembershipProgram program);
    void RemoveMembershipTiers(IEnumerable<MembershipTier> tiers);
    Task AddMembershipTiersAsync(IEnumerable<MembershipTier> tiers, CancellationToken ct = default);
    Task<MembershipTier?> GetMembershipTierByIdAsync(Guid id, CancellationToken ct = default);

    // ── Voucher template ────────────────────────────────────────────────
    Task<List<VoucherTemplate>> GetVoucherTemplatesAsync(CancellationToken ct = default);
    Task<VoucherTemplate?> GetVoucherTemplateByIdAsync(Guid id, CancellationToken ct = default);
    Task AddVoucherTemplateAsync(VoucherTemplate template, CancellationToken ct = default);
    void UpdateVoucherTemplate(VoucherTemplate template);
    void RemoveVoucherTemplate(VoucherTemplate template);
}
