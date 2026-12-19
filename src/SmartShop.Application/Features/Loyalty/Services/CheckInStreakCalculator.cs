using SmartShop.Domain.Entities;
using SmartShop.Domain.Enums;

namespace SmartShop.Application.Features.Loyalty.Services;

/// <summary>
/// Tính mốc điểm danh kế tiếp dựa trên lần điểm danh gần nhất và chính sách bỏ ngày.
/// </summary>
public static class CheckInStreakCalculator
{
    public static (int Streak, int NextDayIndex) Calculate(
        DailyCheckIn? latest,
        DateOnly today,
        CheckInProgram program)
    {
        var cycle = Math.Max(1, program.CycleDays);
        if (latest is null) return (0, 1);

        var dayGap = today.DayNumber - latest.CheckInDate.DayNumber;

        var streak = dayGap switch
        {
            // Điểm danh hôm nay hoặc hôm qua: chuỗi tiếp tục.
            0 or 1 => latest.DayIndex,
            // Bỏ ngày: giữ chuỗi hay reset theo cấu hình.
            _ => program.MissPolicy == CheckInMissPolicy.KeepStreak ? latest.DayIndex : 0
        };

        var next = streak + 1;
        if (next > cycle)
            next = program.LoopAfterCycle ? 1 : cycle;

        return (streak, next);
    }
}
