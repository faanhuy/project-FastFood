using SmartShop.Domain.Common;
using SmartShop.Domain.Common.Exceptions;
using SmartShop.Domain.Enums;

namespace SmartShop.Domain.Entities;

/// <summary>
/// Chương trình điểm danh nhận quà. Admin cấu hình thời gian chạy, chính sách bỏ ngày
/// và danh sách quà theo từng mốc ngày.
/// </summary>
public class CheckInProgram : BaseAuditableEntity
{
    public string Name { get; private set; } = string.Empty;
    public string? Description { get; private set; }
    public DateTime StartAt { get; private set; }
    public DateTime EndAt { get; private set; }
    public bool IsActive { get; private set; }
    public CheckInMissPolicy MissPolicy { get; private set; }
    public int CycleDays { get; private set; }
    public bool LoopAfterCycle { get; private set; }

    private readonly List<CheckInDayReward> _rewards = [];
    public IReadOnlyCollection<CheckInDayReward> Rewards => _rewards.AsReadOnly();

    private CheckInProgram() { }

    public static CheckInProgram Create(
        string name,
        string? description,
        DateTime startAt,
        DateTime endAt,
        CheckInMissPolicy missPolicy,
        int cycleDays,
        bool loopAfterCycle = true)
    {
        ArgumentException.ThrowIfNullOrWhiteSpace(name);
        if (endAt <= startAt)
            throw new ConflictException("validation.date_from_before_to", null);
        if (cycleDays < 1)
            throw new ConflictException("validation.checkin_cycle_invalid", null);

        return new CheckInProgram
        {
            Name = name.Trim(),
            Description = description?.Trim(),
            StartAt = startAt,
            EndAt = endAt,
            IsActive = true,
            MissPolicy = missPolicy,
            CycleDays = cycleDays,
            LoopAfterCycle = loopAfterCycle
        };
    }

    public void Update(
        string name,
        string? description,
        DateTime startAt,
        DateTime endAt,
        CheckInMissPolicy missPolicy,
        int cycleDays,
        bool loopAfterCycle)
    {
        ArgumentException.ThrowIfNullOrWhiteSpace(name);
        if (endAt <= startAt)
            throw new ConflictException("validation.date_from_before_to", null);
        if (cycleDays < 1)
            throw new ConflictException("validation.checkin_cycle_invalid", null);

        Name = name.Trim();
        Description = description?.Trim();
        StartAt = startAt;
        EndAt = endAt;
        MissPolicy = missPolicy;
        CycleDays = cycleDays;
        LoopAfterCycle = loopAfterCycle;
    }

    public void Activate() => IsActive = true;
    public void Deactivate() => IsActive = false;

    /// <summary>Chương trình chỉ chạy khi đang bật và nằm trong khoảng thời gian cấu hình.</summary>
    public bool IsEffectiveAt(DateTime at) => IsActive && StartAt <= at && at <= EndAt;

    public void ReplaceRewards(IEnumerable<CheckInDayReward> rewards)
    {
        _rewards.Clear();
        _rewards.AddRange(rewards);
    }

    public CheckInDayReward? GetRewardForDay(int dayIndex)
        => _rewards.FirstOrDefault(r => r.DayIndex == dayIndex);
}
