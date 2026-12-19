using SmartShop.Domain.Common;
using SmartShop.Domain.Common.Exceptions;

namespace SmartShop.Domain.Entities;

/// <summary>
/// Chương trình hạng thành viên. Hạng được xác định theo tổng số tiền đã tiêu
/// (chỉ tính đơn đã giao, trừ lại khi đơn đã giao bị huỷ/hoàn trả).
/// </summary>
public class MembershipProgram : BaseAuditableEntity
{
    public string Name { get; private set; } = string.Empty;
    public bool IsActive { get; private set; }
    public DateTime? StartAt { get; private set; }
    public DateTime? EndAt { get; private set; }

    private readonly List<MembershipTier> _tiers = [];
    public IReadOnlyCollection<MembershipTier> Tiers => _tiers.AsReadOnly();

    private MembershipProgram() { }

    public static MembershipProgram Create(
        string name,
        DateTime? startAt = null,
        DateTime? endAt = null)
    {
        ArgumentException.ThrowIfNullOrWhiteSpace(name);
        if (startAt.HasValue && endAt.HasValue && endAt <= startAt)
            throw new ConflictException("validation.date_from_before_to", null);

        return new MembershipProgram
        {
            Name = name.Trim(),
            IsActive = true,
            StartAt = startAt,
            EndAt = endAt
        };
    }

    public void Update(string name, DateTime? startAt, DateTime? endAt)
    {
        ArgumentException.ThrowIfNullOrWhiteSpace(name);
        if (startAt.HasValue && endAt.HasValue && endAt <= startAt)
            throw new ConflictException("validation.date_from_before_to", null);

        Name = name.Trim();
        StartAt = startAt;
        EndAt = endAt;
    }

    public void Activate() => IsActive = true;
    public void Deactivate() => IsActive = false;

    public bool IsEffectiveAt(DateTime at)
        => IsActive
           && (!StartAt.HasValue || StartAt <= at)
           && (!EndAt.HasValue || at <= EndAt);

    public void ReplaceTiers(IEnumerable<MembershipTier> tiers)
    {
        _tiers.Clear();
        _tiers.AddRange(tiers.OrderBy(t => t.MinSpend));
    }

    /// <summary>Hạng cao nhất có mốc chi tiêu không vượt quá tổng chi tiêu.</summary>
    public MembershipTier? ResolveTier(decimal totalSpent)
        => _tiers
            .Where(t => t.MinSpend <= totalSpent)
            .OrderByDescending(t => t.MinSpend)
            .FirstOrDefault();
}
