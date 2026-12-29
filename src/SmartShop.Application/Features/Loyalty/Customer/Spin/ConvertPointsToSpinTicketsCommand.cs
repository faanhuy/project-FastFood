using MediatR;
using SmartShop.Application.Common.Utilities;
using SmartShop.Application.Interfaces;
using SmartShop.Domain.Common.Exceptions;
using SmartShop.Domain.Entities;
using SmartShop.Domain.Enums;
using SmartShop.Domain.Interfaces;

namespace SmartShop.Application.Features.Loyalty.Customer.Spin;

public record ConvertPointsToSpinTicketsCommand(Guid UserId, Guid ProgramId, int Tickets) : IRequest<int>;

public class ConvertPointsToSpinTicketsCommandHandler(
    ILoyaltyProgramRepository programRepository,
    IUserRewardRepository userRewardRepository,
    ILoyaltyRepository loyaltyRepository,
    IAppSettingRepository appSettingRepository,
    IUnitOfWork unitOfWork)
    : IRequestHandler<ConvertPointsToSpinTicketsCommand, int>
{
    private const int DefaultValidDays = 30;

    public async Task<int> Handle(ConvertPointsToSpinTicketsCommand request, CancellationToken ct)
    {
        if (request.Tickets < 1)
            throw new ConflictException("validation.quantity_invalid", null);
        if (request.ProgramId == Guid.Empty)
            throw new ConflictException("error.spin_no_active_program", null);

        var now = VietnamTime.Now;
        var today = DateOnly.FromDateTime(now);
        var dayStart = DateTime.SpecifyKind(today.ToDateTime(TimeOnly.MinValue), DateTimeKind.Utc);
        var dayEnd = dayStart.AddDays(1);

        var program = await programRepository.GetSpinProgramByIdAsync(request.ProgramId, ct);
        if (program is null || !program.IsEffectiveAt(now))
            throw new ConflictException("error.spin_no_active_program", null);

        if (program.MaxTicketsPerDayFromPoints > 0)
        {
            var converted = await userRewardRepository.GetTicketsConvertedTodayAsync(
                request.UserId, program.Id, dayStart, dayEnd, ct);
            if (converted + request.Tickets > program.MaxTicketsPerDayFromPoints)
                throw new ConflictException("error.spin_ticket_daily_limit", null);
        }

        var account = await loyaltyRepository.GetByUserIdAsync(request.UserId, ct)
            ?? throw new NotFoundException("LoyaltyAccount", request.UserId);

        var cost = request.Tickets * program.PointsPerTicket;
        if (cost > account.TotalPoints)
            throw new ConflictException("error.loyalty_insufficient_points", null);

        var validDays = (int)await appSettingRepository.GetDoubleAsync("Loyalty:TicketValidDays", DefaultValidDays, ct);
        if (validDays <= 0) validDays = DefaultValidDays;

        // Vé đổi bằng điểm thuộc riêng chương trình đã chọn.
        var lot = SpinTicketLot.Create(
            request.UserId, request.Tickets, SpinTicketSourceType.PointConversion,
            null, now.AddDays(validDays), program.Id);
        await userRewardRepository.AddTicketLotAsync(lot, ct);

        var transaction = account.SpendPointsForSpinTickets(
            cost, lot.Id, $"Đổi {request.Tickets} vé quay");
        await loyaltyRepository.AddTransactionAsync(transaction, ct);

        var availableBefore = await userRewardRepository.GetAvailableTicketCountAsync(
            request.UserId, program.Id, now, ct);

        await unitOfWork.SaveChangesAsync(ct);
        return availableBefore + request.Tickets;
    }
}
