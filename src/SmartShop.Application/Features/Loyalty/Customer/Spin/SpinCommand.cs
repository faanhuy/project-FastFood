using System.Security.Cryptography;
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

namespace SmartShop.Application.Features.Loyalty.Customer.Spin;

public record SpinCommand(Guid UserId, Guid ProgramId, string ClientRequestId) : IRequest<SpinResultDto>;

public class SpinCommandHandler(
    ILoyaltyProgramRepository programRepository,
    IUserRewardRepository userRewardRepository,
    ILoyaltyRepository loyaltyRepository,
    RewardFulfillmentService rewardFulfillmentService,
    IUnitOfWork unitOfWork)
    : IRequestHandler<SpinCommand, SpinResultDto>
{
    public async Task<SpinResultDto> Handle(SpinCommand request, CancellationToken ct)
    {
        if (string.IsNullOrWhiteSpace(request.ClientRequestId))
            throw new ConflictException("validation.request_id_invalid", null);
        if (request.ProgramId == Guid.Empty)
            throw new ConflictException("error.spin_no_active_program", null);

        var nowVn = VietnamTime.Now;
        var nowUtc = DateTime.UtcNow;
        var today = DateOnly.FromDateTime(nowVn);
        var dayStart = DateTime.SpecifyKind(today.ToDateTime(TimeOnly.MinValue), DateTimeKind.Utc);
        var dayEnd = dayStart.AddDays(1);

        // Retry mạng: cùng request id trả lại đúng kết quả cũ, không trừ vé lần nữa.
        var existing = await userRewardRepository.GetSpinByRequestIdAsync(
            request.UserId, request.ClientRequestId, ct);
        if (existing is not null)
        {
            var previous = JsonSerializer.Deserialize<SpinResultDto>(existing.PrizeSnapshot)
                ?? throw new ConflictException("error.spin_already_processed", null);
            var currentTickets = await userRewardRepository.GetAvailableTicketCountAsync(
                request.UserId, request.ProgramId, nowVn, ct);
            return previous with { RemainingTickets = currentTickets, ProgramId = request.ProgramId };
        }

        // Chương trình khách chọn phải đang chạy; nhiều chương trình có thể chạy song song.
        var program = await programRepository.GetSpinProgramByIdAsync(request.ProgramId, ct);
        if (program is null || !program.IsEffectiveAt(nowVn))
            throw new ConflictException("error.spin_no_active_program", null);

        if (program.DailySpinLimit > 0)
        {
            var spinsToday = await userRewardRepository.CountSpinsTodayAsync(
                request.UserId, program.Id, dayStart, dayEnd, ct);
            if (spinsToday >= program.DailySpinLimit)
                throw new ConflictException("error.spin_daily_limit", null);
        }

        var lots = await userRewardRepository.GetUsableTicketLotsAsync(request.UserId, program.Id, nowVn, ct);
        if (lots.Sum(l => l.Remaining) < 1)
            throw new ConflictException("error.spin_no_tickets", null);

        var prizes = program.GetAvailablePrizes();
        if (prizes.Count == 0)
            throw new ConflictException("error.spin_no_prizes", null);

        var prize = SelectPrize(prizes);

        // Tiêu 1 vé FIFO (hạn gần nhất trước).
        foreach (var lot in lots)
        {
            if (lot.Consume(1, nowVn) == 1) break;
        }

        prize.Consume();

        var account = await loyaltyRepository.GetByUserIdAsync(request.UserId, ct)
            ?? throw new NotFoundException("LoyaltyAccount", request.UserId);

        var history = SpinHistory.Create(
            request.UserId, program.Id, prize.Id, costTickets: 1, prizeSnapshot: "{}",
            clientRequestId: request.ClientRequestId);

        RewardType? rewardType = prize.PrizeType switch
        {
            SpinPrizeType.Voucher => RewardType.Voucher,
            SpinPrizeType.Product => RewardType.Product,
            SpinPrizeType.Points => RewardType.Points,
            SpinPrizeType.SpinTicket => RewardType.SpinTicket,
            _ => null
        };

        var grant = new RewardGrantResult(0, 0, null, null, null);
        if (rewardType is not null)
        {
            grant = await rewardFulfillmentService.GrantAsync(
                account,
                rewardType.Value,
                prize.Points,
                prize.SpinTickets,
                prize.VoucherTemplateId,
                prize.ProductId,
                quantity: 1,
                prize.Label,
                VoucherSourceType.Spin,
                SpinTicketSourceType.Spin,
                history.Id,
                isSpin: true,
                nowVn,
                nowUtc,
                ct,
                ticketProgramId: program.Id);
        }

        var result = new SpinResultDto(
            prize.Id,
            prize.Label,
            prize.PrizeType,
            grant.Points,
            grant.SpinTickets,
            grant.VoucherId,
            grant.VoucherCode,
            RemainingTickets: lots.Sum(l => l.Remaining),
            ProgramId: program.Id);

        history.SetPrizeSnapshot(JsonSerializer.Serialize(result));
        await userRewardRepository.AddSpinHistoryAsync(history, ct);

        await unitOfWork.SaveChangesAsync(ct);
        return result;
    }

    /// <summary>Chọn giải theo trọng số, hoàn toàn ở server.</summary>
    private static SpinPrize SelectPrize(IReadOnlyList<SpinPrize> prizes)
    {
        var totalWeight = prizes.Sum(p => p.Weight);
        var roll = RandomNumberGenerator.GetInt32(totalWeight);
        var cumulative = 0;

        foreach (var prize in prizes)
        {
            cumulative += prize.Weight;
            if (roll < cumulative) return prize;
        }

        return prizes[^1];
    }
}
