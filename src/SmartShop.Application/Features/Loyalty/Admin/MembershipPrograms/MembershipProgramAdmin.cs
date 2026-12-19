using MediatR;
using SmartShop.Application.Features.Loyalty.Dtos;
using SmartShop.Application.Interfaces;
using SmartShop.Domain.Common.Exceptions;
using SmartShop.Domain.Entities;
using SmartShop.Domain.Interfaces;

namespace SmartShop.Application.Features.Loyalty.Admin.MembershipPrograms;

public record MembershipTierInput(
    string Name,
    decimal MinSpend,
    int Level,
    string? Color = null,
    string? IconUrl = null,
    string? BenefitsJson = null);

public record CreateMembershipProgramCommand(
    string Name,
    DateTime? StartAt,
    DateTime? EndAt,
    List<MembershipTierInput> Tiers) : IRequest<MembershipProgramDto>;

public class CreateMembershipProgramCommandHandler(
    ILoyaltyProgramRepository programRepository,
    IUnitOfWork unitOfWork)
    : IRequestHandler<CreateMembershipProgramCommand, MembershipProgramDto>
{
    public async Task<MembershipProgramDto> Handle(CreateMembershipProgramCommand request, CancellationToken ct)
    {
        var program = MembershipProgram.Create(request.Name, request.StartAt, request.EndAt);
        program.ReplaceTiers(request.Tiers.Select(t => MembershipTier.Create(
            program.Id, t.Name, t.MinSpend, t.Level, t.Color, t.IconUrl, t.BenefitsJson)));

        await programRepository.AddMembershipProgramAsync(program, ct);
        await unitOfWork.SaveChangesAsync(ct);
        return MembershipProgramDto.From(program);
    }
}

public record UpdateMembershipProgramCommand(
    Guid Id,
    string Name,
    DateTime? StartAt,
    DateTime? EndAt,
    List<MembershipTierInput> Tiers) : IRequest<MembershipProgramDto>;

public class UpdateMembershipProgramCommandHandler(
    ILoyaltyProgramRepository programRepository,
    IUnitOfWork unitOfWork)
    : IRequestHandler<UpdateMembershipProgramCommand, MembershipProgramDto>
{
    public async Task<MembershipProgramDto> Handle(UpdateMembershipProgramCommand request, CancellationToken ct)
    {
        var program = await programRepository.GetMembershipProgramByIdAsync(request.Id, ct)
            ?? throw new NotFoundException("MembershipProgram", request.Id);

        program.Update(request.Name, request.StartAt, request.EndAt);

        var duplicateLevel = request.Tiers
            .GroupBy(t => t.Level)
            .FirstOrDefault(g => g.Count() > 1);
        if (duplicateLevel is not null)
            throw new ConflictException("error.membership_tier_duplicated",
                new Dictionary<string, string> { ["level"] = duplicateLevel.Key.ToString() });

        var duplicateMinSpend = request.Tiers
            .GroupBy(t => t.MinSpend)
            .FirstOrDefault(g => g.Count() > 1);
        if (duplicateMinSpend is not null)
            throw new ConflictException("error.membership_minspend_duplicated",
                new Dictionary<string, string> { ["amount"] = duplicateMinSpend.Key.ToString("N0") });

        // Giữ lại row theo Level để không vi phạm unique index (ProgramId, Level).
        var existingByLevel = program.Tiers
            .GroupBy(t => t.Level)
            .ToDictionary(g => g.Key, g => g.First());

        var toRemove = program.Tiers.ToList();
        var kept = new List<MembershipTier>();
        var toAdd = new List<MembershipTier>();

        foreach (var tier in request.Tiers)
        {
            if (existingByLevel.TryGetValue(tier.Level, out var existing))
            {
                existing.Update(
                    tier.Name, tier.MinSpend, tier.Level, tier.Color, tier.IconUrl,
                    tier.BenefitsJson);
                kept.Add(existing);
                toRemove.Remove(existing);
            }
            else
            {
                var created = MembershipTier.Create(
                    program.Id, tier.Name, tier.MinSpend, tier.Level, tier.Color,
                    tier.IconUrl, tier.BenefitsJson);
                kept.Add(created);
                toAdd.Add(created);
            }
        }

        program.ReplaceTiers(kept);
        programRepository.RemoveMembershipTiers(toRemove);
        await programRepository.AddMembershipTiersAsync(toAdd, ct);
        programRepository.UpdateMembershipProgram(program);

        await unitOfWork.SaveChangesAsync(ct);
        return MembershipProgramDto.From(program);
    }
}

public record SetMembershipProgramActiveCommand(Guid Id, bool IsActive) : IRequest<Unit>;

public class SetMembershipProgramActiveCommandHandler(
    ILoyaltyProgramRepository programRepository,
    IUnitOfWork unitOfWork)
    : IRequestHandler<SetMembershipProgramActiveCommand, Unit>
{
    public async Task<Unit> Handle(SetMembershipProgramActiveCommand request, CancellationToken ct)
    {
        var program = await programRepository.GetMembershipProgramByIdAsync(request.Id, ct)
            ?? throw new NotFoundException("MembershipProgram", request.Id);

        if (request.IsActive) program.Activate();
        else program.Deactivate();

        programRepository.UpdateMembershipProgram(program);
        await unitOfWork.SaveChangesAsync(ct);
        return Unit.Value;
    }
}

public record DeleteMembershipProgramCommand(Guid Id) : IRequest<Unit>;

public class DeleteMembershipProgramCommandHandler(
    ILoyaltyProgramRepository programRepository,
    IUnitOfWork unitOfWork)
    : IRequestHandler<DeleteMembershipProgramCommand, Unit>
{
    public async Task<Unit> Handle(DeleteMembershipProgramCommand request, CancellationToken ct)
    {
        var program = await programRepository.GetMembershipProgramByIdAsync(request.Id, ct)
            ?? throw new NotFoundException("MembershipProgram", request.Id);

        programRepository.RemoveMembershipProgram(program);
        await unitOfWork.SaveChangesAsync(ct);
        return Unit.Value;
    }
}

public record GetMembershipProgramsQuery : IRequest<List<MembershipProgramDto>>;

public class GetMembershipProgramsQueryHandler(ILoyaltyProgramRepository programRepository)
    : IRequestHandler<GetMembershipProgramsQuery, List<MembershipProgramDto>>
{
    public async Task<List<MembershipProgramDto>> Handle(GetMembershipProgramsQuery request, CancellationToken ct)
        => (await programRepository.GetMembershipProgramsAsync(ct)).Select(MembershipProgramDto.From).ToList();
}

public record GetMembershipProgramByIdQuery(Guid Id) : IRequest<MembershipProgramDto>;

public class GetMembershipProgramByIdQueryHandler(ILoyaltyProgramRepository programRepository)
    : IRequestHandler<GetMembershipProgramByIdQuery, MembershipProgramDto>
{
    public async Task<MembershipProgramDto> Handle(GetMembershipProgramByIdQuery request, CancellationToken ct)
    {
        var program = await programRepository.GetMembershipProgramByIdAsync(request.Id, ct)
            ?? throw new NotFoundException("MembershipProgram", request.Id);
        return MembershipProgramDto.From(program);
    }
}
