using MediatR;
using SmartShop.Application.Features.Loyalty.Dtos;
using SmartShop.Domain.Enums;
using SmartShop.Domain.Interfaces;

namespace SmartShop.Application.Features.Loyalty.Customer.Vouchers;

public record GetMyVouchersQuery(Guid UserId, int Page = 1, int PageSize = 20)
    : IRequest<PagedResult<UserVoucherDto>>;

public class GetMyVouchersQueryHandler(IUserRewardRepository userRewardRepository)
    : IRequestHandler<GetMyVouchersQuery, PagedResult<UserVoucherDto>>
{
    public async Task<PagedResult<UserVoucherDto>> Handle(GetMyVouchersQuery request, CancellationToken ct)
    {
        var page = Math.Max(1, request.Page);
        var pageSize = Math.Clamp(request.PageSize, 1, 100);

        var (items, totalCount) = await userRewardRepository.GetUserVouchersAsync(
            request.UserId, page, pageSize, ct);

        var now = DateTime.UtcNow;
        var dtos = items.Select(v =>
        {
            var dto = UserVoucherDto.From(v);

            // Trạng thái hiệu lực suy ra từ Coupon: dùng xong khi UsedQuantity chạm MaxUsage.
            var status = v.ExpiresAt <= now
                ? UserVoucherStatus.Expired
                : v.Coupon is not null && v.Coupon.UsedQuantity >= v.Coupon.MaxUsage
                    ? UserVoucherStatus.Used
                    : v.Status;

            return dto with { Status = status };
        }).ToList();

        return new PagedResult<UserVoucherDto>(dtos, totalCount, page, pageSize);
    }
}
