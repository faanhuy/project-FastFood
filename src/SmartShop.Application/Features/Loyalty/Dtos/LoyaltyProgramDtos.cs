using SmartShop.Domain.Entities;
using SmartShop.Domain.Enums;

namespace SmartShop.Application.Features.Loyalty.Dtos;

// ── Admin: chương trình điểm danh ────────────────────────────────────────
public record CheckInDayRewardDto(
    Guid Id,
    int DayIndex,
    string Label,
    string? ImageUrl,
    RewardType RewardType,
    decimal Points,
    int SpinTickets,
    Guid? VoucherTemplateId,
    Guid? ProductId,
    int Quantity)
{
    public static CheckInDayRewardDto From(CheckInDayReward reward) => new(
        reward.Id, reward.DayIndex, reward.Label, reward.ImageUrl, reward.RewardType,
        reward.Points, reward.SpinTickets, reward.VoucherTemplateId, reward.ProductId, reward.Quantity);
}

public record CheckInProgramDto(
    Guid Id,
    string Name,
    string? Description,
    DateTime StartAt,
    DateTime EndAt,
    bool IsActive,
    CheckInMissPolicy MissPolicy,
    int CycleDays,
    bool LoopAfterCycle,
    IReadOnlyList<CheckInDayRewardDto> Rewards,
    DateTime CreatedAt)
{
    public static CheckInProgramDto From(CheckInProgram program) => new(
        program.Id, program.Name, program.Description, program.StartAt, program.EndAt,
        program.IsActive, program.MissPolicy, program.CycleDays, program.LoopAfterCycle,
        program.Rewards.OrderBy(r => r.DayIndex).Select(CheckInDayRewardDto.From).ToList(),
        program.CreatedAt);
}

// ── Admin: vòng quay ────────────────────────────────────────────────────
public record SpinPrizeDto(
    Guid Id,
    string Label,
    string? ImageUrl,
    string? Color,
    int Weight,
    SpinPrizeType PrizeType,
    int? RemainingQuantity,
    decimal Points,
    int SpinTickets,
    Guid? VoucherTemplateId,
    Guid? ProductId,
    int SortOrder)
{
    public static SpinPrizeDto From(SpinPrize prize) => new(
        prize.Id, prize.Label, prize.ImageUrl, prize.Color, prize.Weight, prize.PrizeType,
        prize.RemainingQuantity, prize.Points, prize.SpinTickets, prize.VoucherTemplateId,
        prize.ProductId, prize.SortOrder);
}

public record SpinProgramDto(
    Guid Id,
    string Name,
    string HeaderTitle,
    string? HeaderSubtitle,
    string? BannerImageUrl,
    DateTime StartAt,
    DateTime EndAt,
    bool IsActive,
    int PointsPerTicket,
    int MaxTicketsPerDayFromPoints,
    int DailySpinLimit,
    IReadOnlyList<SpinPrizeDto> Prizes,
    DateTime CreatedAt)
{
    public static SpinProgramDto From(SpinProgram program) => new(
        program.Id, program.Name, program.HeaderTitle, program.HeaderSubtitle, program.BannerImageUrl,
        program.StartAt, program.EndAt, program.IsActive, program.PointsPerTicket,
        program.MaxTicketsPerDayFromPoints, program.DailySpinLimit,
        program.Prizes.OrderBy(p => p.SortOrder).Select(SpinPrizeDto.From).ToList(),
        program.CreatedAt);
}

// ── Admin: hạng thành viên ──────────────────────────────────────────────
public record MembershipTierDto(
    Guid Id,
    string Name,
    decimal MinSpend,
    int Level,
    string? Color,
    string? IconUrl,
    string? BenefitsJson)
{
    public static MembershipTierDto From(MembershipTier tier) => new(
        tier.Id, tier.Name, tier.MinSpend, tier.Level, tier.Color, tier.IconUrl, tier.BenefitsJson);
}

public record MembershipProgramDto(
    Guid Id,
    string Name,
    bool IsActive,
    DateTime? StartAt,
    DateTime? EndAt,
    IReadOnlyList<MembershipTierDto> Tiers,
    DateTime CreatedAt)
{
    public static MembershipProgramDto From(MembershipProgram program) => new(
        program.Id, program.Name, program.IsActive, program.StartAt, program.EndAt,
        program.Tiers.OrderBy(t => t.MinSpend).Select(MembershipTierDto.From).ToList(),
        program.CreatedAt);
}

// ── Admin: voucher template ────────────────────────────────────────────
public record VoucherTemplateDto(
    Guid Id,
    string Name,
    string? Description,
    DiscountType DiscountType,
    decimal DiscountValue,
    decimal? MaxDiscount,
    decimal MinOrderValue,
    int ValidDays,
    Guid? ProductId,
    Guid? CategoryId,
    bool IsActive,
    DateTime CreatedAt)
{
    public static VoucherTemplateDto From(VoucherTemplate template) => new(
        template.Id, template.Name, template.Description, template.DiscountType,
        template.DiscountValue, template.MaxDiscount, template.MinOrderValue, template.ValidDays,
        template.ProductId, template.CategoryId, template.IsActive, template.CreatedAt);
}

// ── Khách: điểm danh ────────────────────────────────────────────────────
public record CheckInStatusDto(
    bool Enabled,
    string? Reason,
    bool CheckedInToday,
    int CurrentStreak,
    int NextDayIndex,
    int CycleDays,
    DateOnly? LastCheckInDate,
    CheckInDayRewardDto? NextReward,
    IReadOnlyList<CheckInDayRewardDto> Rewards);

// ── Khách: vòng quay ────────────────────────────────────────────────────
public record SpinPrizePublicDto(
    Guid Id,
    string Label,
    string? ImageUrl,
    string? Color,
    SpinPrizeType PrizeType,
    decimal Points,
    int SpinTickets);

public record SpinConfigDto(
    Guid ProgramId,
    bool Enabled,
    string? Reason,
    string Name,
    string HeaderTitle,
    string? HeaderSubtitle,
    string? BannerImageUrl,
    int PointsPerTicket,
    int MaxTicketsPerDayFromPoints,
    int DailySpinLimit,
    int AvailableTickets,
    int TicketsConvertedToday,
    int SpinsToday,
    decimal PointBalance,
    IReadOnlyList<SpinPrizePublicDto> Prizes);

public record SpinResultDto(
    Guid PrizeId,
    string Label,
    SpinPrizeType PrizeType,
    decimal Points,
    int SpinTickets,
    Guid? VoucherId,
    string? VoucherCode,
    int RemainingTickets,
    Guid ProgramId);

public record SpinHistoryDto(
    Guid Id,
    Guid ProgramId,
    string? ProgramName,
    string PrizeLabel,
    SpinPrizeType PrizeType,
    decimal Points,
    int SpinTickets,
    string? VoucherCode,
    int CostTickets,
    DateTime CreatedAt);

// ── Khách: ví voucher ──────────────────────────────────────────────────
public record UserVoucherDto(
    Guid Id,
    Guid CouponId,
    string Code,
    string Name,
    string? Description,
    DiscountType DiscountType,
    decimal DiscountValue,
    decimal? MaxDiscount,
    decimal MinOrderValue,
    Guid? ProductId,
    DateTime IssuedAt,
    DateTime ExpiresAt,
    UserVoucherStatus Status,
    VoucherSourceType SourceType)
{
    public static UserVoucherDto From(UserVoucher voucher, Coupon? coupon = null)
    {
        var source = coupon ?? voucher.Coupon;
        return new(
            voucher.Id,
            voucher.CouponId,
            source?.Code ?? string.Empty,
            source?.Description ?? string.Empty,
            source?.Description,
            source?.DiscountType ?? DiscountType.Percentage,
            source?.DiscountValue ?? 0,
            source?.MaxDiscount,
            source?.MinOrderValue ?? 0,
            source?.ProductId,
            voucher.IssuedAt,
            voucher.ExpiresAt,
            voucher.Status,
            voucher.SourceType);
    }
}

// ── Khách: hạng thành viên ──────────────────────────────────────────────
public record MembershipStatusDto(
    bool Enabled,
    string? Reason,
    Guid? TierId,
    string? TierName,
    int Level,
    string? Color,
    decimal TotalSpend,
    string? NextTierName,
    decimal? NextTierMinSpend,
    decimal? SpendToNextTier,
    decimal PointBalance,
    IReadOnlyList<MembershipTierDto> Tiers);
