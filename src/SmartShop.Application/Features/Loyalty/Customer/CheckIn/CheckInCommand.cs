using System.Text.Json;
using MediatR;
using SmartShop.Application.Common.Utilities;
using SmartShop.Application.Features.Loyalty.Dtos;
using SmartShop.Application.Features.Loyalty.Services;
using SmartShop.Application.Interfaces;
using SmartShop.Domain.Common.Exceptions;
using SmartShop.Domain.Entities;
using SmartShop.Domain.Enums;
using SmartShop.Domain.Interfaces;

namespace SmartShop.Application.Features.Loyalty.Customer.CheckIn;

public record CheckInCommand(Guid UserId) : IRequest<CheckInStatusDto>;

public class CheckInCommandHandler(
    ILoyaltyProgramRepository programRepository,
    IUserRewardRepository userRewardRepository,
    ILoyaltyRepository loyaltyRepository,
    RewardFulfillmentService rewardFulfillmentService,
    IUnitOfWork unitOfWork)
    : IRequestHandler<CheckInCommand, CheckInStatusDto>
{
    public async Task<CheckInStatusDto> Handle(CheckInCommand request, CancellationToken ct)
    {
        var nowVn = VietnamTime.Now;
        var nowUtc = DateTime.UtcNow;
        var today = DateOnly.FromDateTime(nowVn);

        var program = await programRepository.GetEffectiveCheckInProgramAsync(nowVn, ct)
            ?? throw new ConflictException("error.checkin_no_active_program", null);

        var existing = await userRewardRepository.GetCheckInAsync(request.UserId, program.Id, today, ct);
        if (existing is not null)
            throw new ConflictException("error.checkin_already_done", null);

        var latest = await userRewardRepository.GetLatestCheckInAsync(request.UserId, program.Id, ct);
        var (_, dayIndex) = CheckInStreakCalculator.Calculate(latest, today, program);

        var reward = program.GetRewardForDay(dayIndex)
            ?? throw new ConflictException("error.checkin_reward_not_configured", null);

        var account = await loyaltyRepository.GetByUserIdAsync(request.UserId, ct);
        if (account is null)
        {
            account = LoyaltyAccount.Create(request.UserId);
            await loyaltyRepository.AddAsync(account, ct);
        }

        var snapshot = JsonSerializer.Serialize(new
        {
            reward.DayIndex,
            reward.Label,
            reward.RewardType,
            reward.Points,
            reward.SpinTickets,
            reward.VoucherTemplateId,
            reward.ProductId,
            reward.Quantity
        });

        var checkIn = DailyCheckIn.Create(request.UserId, program.Id, today, dayIndex, snapshot);
        await userRewardRepository.AddCheckInAsync(checkIn, ct);

        await rewardFulfillmentService.GrantAsync(
            account,
            reward.RewardType,
            reward.Points,
            reward.SpinTickets,
            reward.VoucherTemplateId,
            reward.ProductId,
            reward.Quantity,
            reward.Label,
            VoucherSourceType.CheckIn,
            SpinTicketSourceType.CheckIn,
            checkIn.Id,
            isSpin: false,
            nowVn,
            nowUtc,
            ct);

        await unitOfWork.SaveChangesAsync(ct);

        var (streak, nextDay) = CheckInStreakCalculator.Calculate(checkIn, today, program);
        var nextReward = program.GetRewardForDay(nextDay);

        return new CheckInStatusDto(
            Enabled: true,
            Reason: null,
            CheckedInToday: true,
            CurrentStreak: streak,
            NextDayIndex: nextDay,
            CycleDays: program.CycleDays,
            LastCheckInDate: today,
            NextReward: nextReward is null ? null : CheckInDayRewardDto.From(nextReward),
            Rewards: program.Rewards.OrderBy(r => r.DayIndex).Select(CheckInDayRewardDto.From).ToList());
    }
}
