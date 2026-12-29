using MediatR;
using SmartShop.Application.Common.Utilities;
using SmartShop.Application.Features.Loyalty.Dtos;
using SmartShop.Domain.Interfaces;

namespace SmartShop.Application.Features.Loyalty.Customer.Spin;

public record GetSpinConfigQuery(Guid UserId) : IRequest<List<SpinConfigDto>>;

public class GetSpinConfigQueryHandler(
    ILoyaltyProgramRepository programRepository,
    IUserRewardRepository userRewardRepository,
    ILoyaltyRepository loyaltyRepository)
    : IRequestHandler<GetSpinConfigQuery, List<SpinConfigDto>>
{
    public async Task<List<SpinConfigDto>> Handle(GetSpinConfigQuery request, CancellationToken ct)
    {
        var now = VietnamTime.Now;
        var today = DateOnly.FromDateTime(now);
        var dayStart = DateTime.SpecifyKind(today.ToDateTime(TimeOnly.MinValue), DateTimeKind.Utc);
        var dayEnd = dayStart.AddDays(1);

        // Nhiều chương trình có thể chạy song song: trả hết để khách tự chọn vòng quay.
        var programs = await programRepository.GetEffectiveSpinProgramsAsync(now, ct);
        if (programs.Count == 0) return [];

        var account = await loyaltyRepository.GetByUserIdAsync(request.UserId, ct);
        var pointBalance = account?.TotalPoints ?? 0;

        var result = new List<SpinConfigDto>(programs.Count);
        foreach (var program in programs)
        {
            // Vé của chương trình + vé chung; giới hạn ngày tính riêng từng chương trình.
            var availableTickets = await userRewardRepository.GetAvailableTicketCountAsync(
                request.UserId, program.Id, now, ct);
            var convertedToday = await userRewardRepository.GetTicketsConvertedTodayAsync(
                request.UserId, program.Id, dayStart, dayEnd, ct);
            var spinsToday = await userRewardRepository.CountSpinsTodayAsync(
                request.UserId, program.Id, dayStart, dayEnd, ct);

            var prizes = program.GetAvailablePrizes()
                .Select(p => new SpinPrizePublicDto(
                    p.Id, p.Label, p.ImageUrl, p.Color, p.PrizeType, p.Points, p.SpinTickets))
                .ToList();

            result.Add(new SpinConfigDto(
                program.Id, true, null, program.Name, program.HeaderTitle, program.HeaderSubtitle,
                program.BannerImageUrl, program.PointsPerTicket, program.MaxTicketsPerDayFromPoints,
                program.DailySpinLimit, availableTickets, convertedToday, spinsToday, pointBalance, prizes));
        }

        return result;
    }
}
