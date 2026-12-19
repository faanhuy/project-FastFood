using FluentAssertions;
using SmartShop.Application.Features.Loyalty.Services;
using SmartShop.Domain.Entities;
using SmartShop.Domain.Enums;
using Xunit;

namespace SmartShop.Application.Tests.Loyalty;

public class CheckInStreakCalculatorTests
{
    private static readonly DateOnly Today = new(2026, 12, 19);

    private static CheckInProgram CreateProgram(
        CheckInMissPolicy policy = CheckInMissPolicy.KeepStreak,
        int cycle = 7,
        bool loop = true)
        => CheckInProgram.Create(
            "Điểm danh", null,
            new DateTime(2026, 1, 1), new DateTime(2026, 12, 31),
            policy, cycle, loop);

    private static DailyCheckIn CreateCheckIn(CheckInProgram program, DateOnly date, int dayIndex)
        => DailyCheckIn.Create(Guid.NewGuid(), program.Id, date, dayIndex, "{}");

    [Fact]
    public void NoHistory_StartsAtDayOne()
    {
        var (streak, next) = CheckInStreakCalculator.Calculate(null, Today, CreateProgram());

        streak.Should().Be(0);
        next.Should().Be(1);
    }

    [Fact]
    public void CheckedInYesterday_ContinuesStreak()
    {
        var program = CreateProgram();
        var latest = CreateCheckIn(program, Today.AddDays(-1), 3);

        var (streak, next) = CheckInStreakCalculator.Calculate(latest, Today, program);

        streak.Should().Be(3);
        next.Should().Be(4);
    }

    [Fact]
    public void Gap_KeepStreak_ContinuesFromLastDay()
    {
        var program = CreateProgram(CheckInMissPolicy.KeepStreak);
        var latest = CreateCheckIn(program, Today.AddDays(-3), 2);

        var (streak, next) = CheckInStreakCalculator.Calculate(latest, Today, program);

        streak.Should().Be(2);
        next.Should().Be(3);
    }

    [Fact]
    public void Gap_ResetStreak_RestartsAtDayOne()
    {
        var program = CreateProgram(CheckInMissPolicy.ResetStreak);
        var latest = CreateCheckIn(program, Today.AddDays(-3), 5);

        var (streak, next) = CheckInStreakCalculator.Calculate(latest, Today, program);

        streak.Should().Be(0);
        next.Should().Be(1);
    }

    [Fact]
    public void CycleWrap_LoopsBackToDayOne()
    {
        var program = CreateProgram(cycle: 7, loop: true);
        var latest = CreateCheckIn(program, Today.AddDays(-1), 7);

        var (_, next) = CheckInStreakCalculator.Calculate(latest, Today, program);

        next.Should().Be(1);
    }

    [Fact]
    public void CycleWrap_NoLoop_StaysAtLastDay()
    {
        var program = CreateProgram(cycle: 7, loop: false);
        var latest = CreateCheckIn(program, Today.AddDays(-1), 7);

        var (_, next) = CheckInStreakCalculator.Calculate(latest, Today, program);

        next.Should().Be(7);
    }
}
