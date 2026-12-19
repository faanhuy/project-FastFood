using MediatR;
using SmartShop.Application.Features.Loyalty.Dtos;
using SmartShop.Application.Interfaces;
using SmartShop.Domain.Common.Exceptions;
using SmartShop.Domain.Entities;
using SmartShop.Domain.Enums;
using SmartShop.Domain.Interfaces;

namespace SmartShop.Application.Features.Loyalty.Admin.VoucherTemplates;

public record CreateVoucherTemplateCommand(
    string Name,
    string? Description,
    DiscountType DiscountType,
    decimal DiscountValue,
    decimal? MaxDiscount,
    decimal MinOrderValue,
    int ValidDays,
    Guid? ProductId,
    Guid? CategoryId) : IRequest<VoucherTemplateDto>;

public class CreateVoucherTemplateCommandHandler(
    ILoyaltyProgramRepository programRepository,
    IUnitOfWork unitOfWork)
    : IRequestHandler<CreateVoucherTemplateCommand, VoucherTemplateDto>
{
    public async Task<VoucherTemplateDto> Handle(CreateVoucherTemplateCommand request, CancellationToken ct)
    {
        var template = VoucherTemplate.Create(
            request.Name, request.Description, request.DiscountType, request.DiscountValue,
            request.MaxDiscount, request.MinOrderValue, request.ValidDays,
            request.ProductId, request.CategoryId);

        await programRepository.AddVoucherTemplateAsync(template, ct);
        await unitOfWork.SaveChangesAsync(ct);
        return VoucherTemplateDto.From(template);
    }
}

public record UpdateVoucherTemplateCommand(
    Guid Id,
    string Name,
    string? Description,
    DiscountType DiscountType,
    decimal DiscountValue,
    decimal? MaxDiscount,
    decimal MinOrderValue,
    int ValidDays,
    Guid? ProductId,
    Guid? CategoryId) : IRequest<VoucherTemplateDto>;

public class UpdateVoucherTemplateCommandHandler(
    ILoyaltyProgramRepository programRepository,
    IUnitOfWork unitOfWork)
    : IRequestHandler<UpdateVoucherTemplateCommand, VoucherTemplateDto>
{
    public async Task<VoucherTemplateDto> Handle(UpdateVoucherTemplateCommand request, CancellationToken ct)
    {
        var template = await programRepository.GetVoucherTemplateByIdAsync(request.Id, ct)
            ?? throw new NotFoundException("VoucherTemplate", request.Id);

        template.Update(
            request.Name, request.Description, request.DiscountType, request.DiscountValue,
            request.MaxDiscount, request.MinOrderValue, request.ValidDays,
            request.ProductId, request.CategoryId);

        programRepository.UpdateVoucherTemplate(template);
        await unitOfWork.SaveChangesAsync(ct);
        return VoucherTemplateDto.From(template);
    }
}

public record SetVoucherTemplateActiveCommand(Guid Id, bool IsActive) : IRequest<Unit>;

public class SetVoucherTemplateActiveCommandHandler(
    ILoyaltyProgramRepository programRepository,
    IUnitOfWork unitOfWork)
    : IRequestHandler<SetVoucherTemplateActiveCommand, Unit>
{
    public async Task<Unit> Handle(SetVoucherTemplateActiveCommand request, CancellationToken ct)
    {
        var template = await programRepository.GetVoucherTemplateByIdAsync(request.Id, ct)
            ?? throw new NotFoundException("VoucherTemplate", request.Id);

        if (request.IsActive) template.Activate();
        else template.Deactivate();

        programRepository.UpdateVoucherTemplate(template);
        await unitOfWork.SaveChangesAsync(ct);
        return Unit.Value;
    }
}

public record DeleteVoucherTemplateCommand(Guid Id) : IRequest<Unit>;

public class DeleteVoucherTemplateCommandHandler(
    ILoyaltyProgramRepository programRepository,
    IUnitOfWork unitOfWork)
    : IRequestHandler<DeleteVoucherTemplateCommand, Unit>
{
    public async Task<Unit> Handle(DeleteVoucherTemplateCommand request, CancellationToken ct)
    {
        var template = await programRepository.GetVoucherTemplateByIdAsync(request.Id, ct)
            ?? throw new NotFoundException("VoucherTemplate", request.Id);

        programRepository.RemoveVoucherTemplate(template);
        await unitOfWork.SaveChangesAsync(ct);
        return Unit.Value;
    }
}

public record GetVoucherTemplatesQuery : IRequest<List<VoucherTemplateDto>>;

public class GetVoucherTemplatesQueryHandler(ILoyaltyProgramRepository programRepository)
    : IRequestHandler<GetVoucherTemplatesQuery, List<VoucherTemplateDto>>
{
    public async Task<List<VoucherTemplateDto>> Handle(GetVoucherTemplatesQuery request, CancellationToken ct)
        => (await programRepository.GetVoucherTemplatesAsync(ct)).Select(VoucherTemplateDto.From).ToList();
}

public record GetVoucherTemplateByIdQuery(Guid Id) : IRequest<VoucherTemplateDto>;

public class GetVoucherTemplateByIdQueryHandler(ILoyaltyProgramRepository programRepository)
    : IRequestHandler<GetVoucherTemplateByIdQuery, VoucherTemplateDto>
{
    public async Task<VoucherTemplateDto> Handle(GetVoucherTemplateByIdQuery request, CancellationToken ct)
    {
        var template = await programRepository.GetVoucherTemplateByIdAsync(request.Id, ct)
            ?? throw new NotFoundException("VoucherTemplate", request.Id);
        return VoucherTemplateDto.From(template);
    }
}
