using MediatR;
using SmartShop.Application.Features.Loyalty.Dtos;
using SmartShop.Application.Features.Loyalty.Services;
using SmartShop.Application.Interfaces;
using SmartShop.Domain.Common.Exceptions;
using SmartShop.Domain.Enums;
using SmartShop.Domain.Interfaces;

namespace SmartShop.Application.Features.Loyalty.Admin.Vouchers;

/// <summary>Cấp một voucher cho nhiều khách trong cùng một lần bấm.</summary>
public record GrantVoucherCommand(
    List<Guid> UserIds,
    Guid TemplateId,
    VoucherSourceType SourceType = VoucherSourceType.Admin,
    Guid? SourceId = null) : IRequest<List<UserVoucherDto>>;

public class GrantVoucherCommandHandler(
    VoucherIssuanceService voucherIssuanceService,
    IUnitOfWork unitOfWork)
    : IRequestHandler<GrantVoucherCommand, List<UserVoucherDto>>
{
    public async Task<List<UserVoucherDto>> Handle(GrantVoucherCommand request, CancellationToken ct)
    {
        // Bỏ id rỗng và trùng: mỗi khách nhận đúng một voucher.
        var userIds = request.UserIds.Where(id => id != Guid.Empty).Distinct().ToList();
        if (userIds.Count == 0)
            throw new ConflictException("validation.user_id_invalid", null);

        var granted = new List<UserVoucherDto>(userIds.Count);
        foreach (var userId in userIds)
        {
            var (coupon, voucher) = await voucherIssuanceService.IssueAsync(
                userId,
                request.TemplateId,
                request.SourceType,
                request.SourceId,
                DateTime.UtcNow,
                ct);
            granted.Add(UserVoucherDto.From(voucher, coupon));
        }

        // Lưu một lần: lỗi ở bất kỳ khách nào thì cả lần cấp không được ghi nhận.
        await unitOfWork.SaveChangesAsync(ct);
        return granted;
    }
}
