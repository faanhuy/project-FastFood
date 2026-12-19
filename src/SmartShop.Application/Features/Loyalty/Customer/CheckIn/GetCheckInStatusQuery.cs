using MediatR;
using SmartShop.Application.Common.Utilities;
using SmartShop.Application.Features.Loyalty.Dtos;
using SmartShop.Application.Features.Loyalty.Services;
using SmartShop.Domain.Interfaces;

namespace SmartShop.Application.Features.Loyalty.Customer.CheckIn;

public record GetCheckInStatusQuery(Guid UserId) : IRequest<CheckInStatusDto>;

public class GetCheckInStatusQueryHandler(
    ILoyaltyProgramRepository programRepository,
    IUserRewardRepository userRewardRepository)
    : IRequestHandler<GetCheckInStatusQuery, CheckInStatusDto>
{
    public async Task<CheckInStatusDto> Handle(GetCheckInStatusQuery request, CancellationToken ct)
    {
        var now = VietnamTime.Now;
        var today = DateOnly.FromDateTime(now);

        var program = await programRepository.GetEffectiveCheckInProgramAsync(now, ct);
        if (program is null)
            return new CheckInStatusDto(false, "no_active_program", false, 0, 1, 0, null, null, []);

        var latest = await userRewardRepository.GetLatestCheckInAsync(request.UserId, program.Id, ct);
        var (streak, nextDay) = CheckInStreakCalculator.Calculate(latest, today, program);
        var checkedInToday = latest?.CheckInDate == today;
        var nextReward = program.GetRewardForDay(nextDay);

        return new CheckInStatusDto(
            Enabled: true,
            Reason: null,
            CheckedInToday: checkedInToday,
            CurrentStreak: streak,
            NextDayIndex: nextDay,
            CycleDays: program.CycleDays,
            LastCheckInDate: latest?.CheckInDate,
            NextReward: nextReward is null ? null : CheckInDayRewardDto.From(nextReward),
            Rewards: program.Rewards.OrderBy(r => r.DayIndex).Select(CheckInDayRewardDto.From).ToList());
    }
}
