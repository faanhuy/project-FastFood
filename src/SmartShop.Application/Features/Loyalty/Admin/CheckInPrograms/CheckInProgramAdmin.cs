using MediatR;
using SmartShop.Application.Features.Loyalty.Dtos;
using SmartShop.Application.Interfaces;
using SmartShop.Domain.Common.Exceptions;
using SmartShop.Domain.Entities;
using SmartShop.Domain.Enums;
using SmartShop.Domain.Interfaces;

namespace SmartShop.Application.Features.Loyalty.Admin.CheckInPrograms;

public record CheckInRewardInput(
    int DayIndex,
    string Label,
    RewardType RewardType,
    decimal Points = 0,
    int SpinTickets = 0,
    Guid? VoucherTemplateId = null,
    Guid? ProductId = null,
    int Quantity = 1,
    string? ImageUrl = null);

public record CreateCheckInProgramCommand(
    string Name,
    string? Description,
    DateTime StartAt,
    DateTime EndAt,
    CheckInMissPolicy MissPolicy,
    int CycleDays,
    bool LoopAfterCycle,
    List<CheckInRewardInput> Rewards) : IRequest<CheckInProgramDto>;

public class CreateCheckInProgramCommandHandler(
    ILoyaltyProgramRepository programRepository,
    IUnitOfWork unitOfWork)
    : IRequestHandler<CreateCheckInProgramCommand, CheckInProgramDto>
{
    public async Task<CheckInProgramDto> Handle(CreateCheckInProgramCommand request, CancellationToken ct)
    {
        var program = CheckInProgram.Create(
            request.Name, request.Description, request.StartAt, request.EndAt,
            request.MissPolicy, request.CycleDays, request.LoopAfterCycle);

        program.ReplaceRewards(request.Rewards.Select(r => CheckInDayReward.Create(
            program.Id, r.DayIndex, r.Label, r.RewardType, r.Points, r.SpinTickets,
            r.VoucherTemplateId, r.ProductId, r.Quantity, r.ImageUrl)));

        await programRepository.AddCheckInProgramAsync(program, ct);
        await unitOfWork.SaveChangesAsync(ct);
        return CheckInProgramDto.From(program);
    }
}

public record UpdateCheckInProgramCommand(
    Guid Id,
    string Name,
    string? Description,
    DateTime StartAt,
    DateTime EndAt,
    CheckInMissPolicy MissPolicy,
    int CycleDays,
    bool LoopAfterCycle,
    List<CheckInRewardInput> Rewards) : IRequest<CheckInProgramDto>;

public class UpdateCheckInProgramCommandHandler(
    ILoyaltyProgramRepository programRepository,
    IUnitOfWork unitOfWork)
    : IRequestHandler<UpdateCheckInProgramCommand, CheckInProgramDto>
{
    public async Task<CheckInProgramDto> Handle(UpdateCheckInProgramCommand request, CancellationToken ct)
    {
        var program = await programRepository.GetCheckInProgramByIdAsync(request.Id, ct)
            ?? throw new NotFoundException("CheckInProgram", request.Id);

        program.Update(
            request.Name, request.Description, request.StartAt, request.EndAt,
            request.MissPolicy, request.CycleDays, request.LoopAfterCycle);

        var duplicateDay = request.Rewards
            .GroupBy(r => r.DayIndex)
            .FirstOrDefault(g => g.Count() > 1);
        if (duplicateDay is not null)
            throw new ConflictException("error.checkin_day_duplicated",
                new Dictionary<string, string> { ["day"] = duplicateDay.Key.ToString() });

        // Cập nhật tại chỗ các mốc trùng DayIndex để không vi phạm unique index
        // (ProgramId, DayIndex) khi EF chèn row mới trước khi xoá row cũ.
        var existingByDay = program.Rewards
            .GroupBy(r => r.DayIndex)
            .ToDictionary(g => g.Key, g => g.First());

        var toRemove = program.Rewards.ToList();
        var kept = new List<CheckInDayReward>();
        var toAdd = new List<CheckInDayReward>();

        foreach (var reward in request.Rewards)
        {
            if (existingByDay.TryGetValue(reward.DayIndex, out var existing))
            {
                existing.Update(
                    reward.DayIndex, reward.Label, reward.RewardType, reward.Points,
                    reward.SpinTickets, reward.VoucherTemplateId, reward.ProductId,
                    reward.Quantity, reward.ImageUrl);
                kept.Add(existing);
                toRemove.Remove(existing);
            }
            else
            {
                var created = CheckInDayReward.Create(
                    program.Id, reward.DayIndex, reward.Label, reward.RewardType,
                    reward.Points, reward.SpinTickets, reward.VoucherTemplateId,
                    reward.ProductId, reward.Quantity, reward.ImageUrl);
                kept.Add(created);
                toAdd.Add(created);
            }
        }

        program.ReplaceRewards(kept);
        programRepository.RemoveCheckInRewards(toRemove);
        await programRepository.AddCheckInRewardsAsync(toAdd, ct);
        programRepository.UpdateCheckInProgram(program);

        await unitOfWork.SaveChangesAsync(ct);
        return CheckInProgramDto.From(program);
    }
}

public record SetCheckInProgramActiveCommand(Guid Id, bool IsActive) : IRequest<Unit>;

public class SetCheckInProgramActiveCommandHandler(
    ILoyaltyProgramRepository programRepository,
    IUnitOfWork unitOfWork)
    : IRequestHandler<SetCheckInProgramActiveCommand, Unit>
{
    public async Task<Unit> Handle(SetCheckInProgramActiveCommand request, CancellationToken ct)
    {
        var program = await programRepository.GetCheckInProgramByIdAsync(request.Id, ct)
            ?? throw new NotFoundException("CheckInProgram", request.Id);

        if (request.IsActive) program.Activate();
        else program.Deactivate();

        programRepository.UpdateCheckInProgram(program);
        await unitOfWork.SaveChangesAsync(ct);
        return Unit.Value;
    }
}

public record DeleteCheckInProgramCommand(Guid Id) : IRequest<Unit>;

public class DeleteCheckInProgramCommandHandler(
    ILoyaltyProgramRepository programRepository,
    IUnitOfWork unitOfWork)
    : IRequestHandler<DeleteCheckInProgramCommand, Unit>
{
    public async Task<Unit> Handle(DeleteCheckInProgramCommand request, CancellationToken ct)
    {
        var program = await programRepository.GetCheckInProgramByIdAsync(request.Id, ct)
            ?? throw new NotFoundException("CheckInProgram", request.Id);

        programRepository.RemoveCheckInProgram(program);
        await unitOfWork.SaveChangesAsync(ct);
        return Unit.Value;
    }
}

public record GetCheckInProgramsQuery : IRequest<List<CheckInProgramDto>>;

public class GetCheckInProgramsQueryHandler(ILoyaltyProgramRepository programRepository)
    : IRequestHandler<GetCheckInProgramsQuery, List<CheckInProgramDto>>
{
    public async Task<List<CheckInProgramDto>> Handle(GetCheckInProgramsQuery request, CancellationToken ct)
        => (await programRepository.GetCheckInProgramsAsync(ct)).Select(CheckInProgramDto.From).ToList();
}

public record GetCheckInProgramByIdQuery(Guid Id) : IRequest<CheckInProgramDto>;

public class GetCheckInProgramByIdQueryHandler(ILoyaltyProgramRepository programRepository)
    : IRequestHandler<GetCheckInProgramByIdQuery, CheckInProgramDto>
{
    public async Task<CheckInProgramDto> Handle(GetCheckInProgramByIdQuery request, CancellationToken ct)
    {
        var program = await programRepository.GetCheckInProgramByIdAsync(request.Id, ct)
            ?? throw new NotFoundException("CheckInProgram", request.Id);
        return CheckInProgramDto.From(program);
    }
}
