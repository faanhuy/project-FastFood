using SmartShop.Domain.Common;
using SmartShop.Domain.Common.Exceptions;

namespace SmartShop.Domain.Entities;

/// <summary>
/// Lịch sử một lần điểm danh. Unique (UserId, ProgramId, CheckInDate) chống điểm danh trùng.
/// RewardSnapshot giữ nguyên quà đã nhận để đối soát khi admin sửa chương trình sau này.
/// </summary>
public class DailyCheckIn : BaseAuditableEntity
{
    public Guid UserId { get; private set; }
    public Guid ProgramId { get; private set; }
    public DateOnly CheckInDate { get; private set; }
    public int DayIndex { get; private set; }
    public string RewardSnapshot { get; private set; } = "{}";

    private DailyCheckIn() { }

    public static DailyCheckIn Create(
        Guid userId,
        Guid programId,
        DateOnly checkInDate,
        int dayIndex,
        string rewardSnapshot)
    {
        if (userId == Guid.Empty)
            throw new ConflictException("validation.user_id_invalid", null);
        if (programId == Guid.Empty)
            throw new ConflictException("validation.program_id_invalid", null);
        if (dayIndex < 1)
            throw new ConflictException("validation.checkin_day_invalid", null);

        return new DailyCheckIn
        {
            UserId = userId,
            ProgramId = programId,
            CheckInDate = checkInDate,
            DayIndex = dayIndex,
            RewardSnapshot = string.IsNullOrWhiteSpace(rewardSnapshot) ? "{}" : rewardSnapshot
        };
    }
}
