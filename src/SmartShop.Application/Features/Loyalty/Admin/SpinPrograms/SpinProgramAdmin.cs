using MediatR;
using SmartShop.Application.Features.Loyalty.Dtos;
using SmartShop.Application.Interfaces;
using SmartShop.Domain.Common.Exceptions;
using SmartShop.Domain.Entities;
using SmartShop.Domain.Enums;
using SmartShop.Domain.Interfaces;

namespace SmartShop.Application.Features.Loyalty.Admin.SpinPrograms;

public record SpinPrizeInput(
    string Label,
    SpinPrizeType PrizeType,
    int Weight,
    int? RemainingQuantity = null,
    decimal Points = 0,
    int SpinTickets = 0,
    Guid? VoucherTemplateId = null,
    Guid? ProductId = null,
    string? ImageUrl = null,
    string? Color = null,
    int SortOrder = 0);

public record CreateSpinProgramCommand(
    string Name,
    string HeaderTitle,
    string? HeaderSubtitle,
    string? BannerImageUrl,
    DateTime StartAt,
    DateTime EndAt,
    int PointsPerTicket,
    int MaxTicketsPerDayFromPoints,
    int DailySpinLimit,
    List<SpinPrizeInput> Prizes) : IRequest<SpinProgramDto>;

public class CreateSpinProgramCommandHandler(
    ILoyaltyProgramRepository programRepository,
    IUnitOfWork unitOfWork)
    : IRequestHandler<CreateSpinProgramCommand, SpinProgramDto>
{
    public async Task<SpinProgramDto> Handle(CreateSpinProgramCommand request, CancellationToken ct)
    {
        var program = SpinProgram.Create(
            request.Name, request.HeaderTitle, request.HeaderSubtitle, request.BannerImageUrl,
            request.StartAt, request.EndAt, request.PointsPerTicket,
            request.MaxTicketsPerDayFromPoints, request.DailySpinLimit);

        program.ReplacePrizes(request.Prizes.Select(p => SpinPrize.Create(
            program.Id, p.Label, p.PrizeType, p.Weight, p.RemainingQuantity, p.Points,
            p.SpinTickets, p.VoucherTemplateId, p.ProductId, p.ImageUrl, p.Color, p.SortOrder)));

        await programRepository.AddSpinProgramAsync(program, ct);
        await unitOfWork.SaveChangesAsync(ct);
        return SpinProgramDto.From(program);
    }
}

public record UpdateSpinProgramCommand(
    Guid Id,
    string Name,
    string HeaderTitle,
    string? HeaderSubtitle,
    string? BannerImageUrl,
    DateTime StartAt,
    DateTime EndAt,
    int PointsPerTicket,
    int MaxTicketsPerDayFromPoints,
    int DailySpinLimit,
    List<SpinPrizeInput> Prizes) : IRequest<SpinProgramDto>;

public class UpdateSpinProgramCommandHandler(
    ILoyaltyProgramRepository programRepository,
    IUnitOfWork unitOfWork)
    : IRequestHandler<UpdateSpinProgramCommand, SpinProgramDto>
{
    public async Task<SpinProgramDto> Handle(UpdateSpinProgramCommand request, CancellationToken ct)
    {
        var program = await programRepository.GetSpinProgramByIdAsync(request.Id, ct)
            ?? throw new NotFoundException("SpinProgram", request.Id);

        program.Update(
            request.Name, request.HeaderTitle, request.HeaderSubtitle, request.BannerImageUrl,
            request.StartAt, request.EndAt, request.PointsPerTicket,
            request.MaxTicketsPerDayFromPoints, request.DailySpinLimit);

        var oldPrizes = program.Prizes.ToList();
        var newPrizes = request.Prizes.Select(p => SpinPrize.Create(
            program.Id, p.Label, p.PrizeType, p.Weight, p.RemainingQuantity, p.Points,
            p.SpinTickets, p.VoucherTemplateId, p.ProductId, p.ImageUrl, p.Color, p.SortOrder)).ToList();
        program.ReplacePrizes(newPrizes);
        programRepository.RemoveSpinPrizes(oldPrizes);
        await programRepository.AddSpinPrizesAsync(newPrizes, ct);
        programRepository.UpdateSpinProgram(program);

        await unitOfWork.SaveChangesAsync(ct);
        return SpinProgramDto.From(program);
    }
}

public record SetSpinProgramActiveCommand(Guid Id, bool IsActive) : IRequest<Unit>;

public class SetSpinProgramActiveCommandHandler(
    ILoyaltyProgramRepository programRepository,
    IUnitOfWork unitOfWork)
    : IRequestHandler<SetSpinProgramActiveCommand, Unit>
{
    public async Task<Unit> Handle(SetSpinProgramActiveCommand request, CancellationToken ct)
    {
        var program = await programRepository.GetSpinProgramByIdAsync(request.Id, ct)
            ?? throw new NotFoundException("SpinProgram", request.Id);

        if (request.IsActive) program.Activate();
        else program.Deactivate();

        programRepository.UpdateSpinProgram(program);
        await unitOfWork.SaveChangesAsync(ct);
        return Unit.Value;
    }
}

public record DeleteSpinProgramCommand(Guid Id) : IRequest<Unit>;

public class DeleteSpinProgramCommandHandler(
    ILoyaltyProgramRepository programRepository,
    IUnitOfWork unitOfWork)
    : IRequestHandler<DeleteSpinProgramCommand, Unit>
{
    public async Task<Unit> Handle(DeleteSpinProgramCommand request, CancellationToken ct)
    {
        var program = await programRepository.GetSpinProgramByIdAsync(request.Id, ct)
            ?? throw new NotFoundException("SpinProgram", request.Id);

        programRepository.RemoveSpinProgram(program);
        await unitOfWork.SaveChangesAsync(ct);
        return Unit.Value;
    }
}

public record GetSpinProgramsQuery : IRequest<List<SpinProgramDto>>;

public class GetSpinProgramsQueryHandler(ILoyaltyProgramRepository programRepository)
    : IRequestHandler<GetSpinProgramsQuery, List<SpinProgramDto>>
{
    public async Task<List<SpinProgramDto>> Handle(GetSpinProgramsQuery request, CancellationToken ct)
        => (await programRepository.GetSpinProgramsAsync(ct)).Select(SpinProgramDto.From).ToList();
}

public record GetSpinProgramByIdQuery(Guid Id) : IRequest<SpinProgramDto>;

public class GetSpinProgramByIdQueryHandler(ILoyaltyProgramRepository programRepository)
    : IRequestHandler<GetSpinProgramByIdQuery, SpinProgramDto>
{
    public async Task<SpinProgramDto> Handle(GetSpinProgramByIdQuery request, CancellationToken ct)
    {
        var program = await programRepository.GetSpinProgramByIdAsync(request.Id, ct)
            ?? throw new NotFoundException("SpinProgram", request.Id);
        return SpinProgramDto.From(program);
    }
}
