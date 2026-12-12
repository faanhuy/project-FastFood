using MediatR;
using SmartShop.Application.Common.Utilities;
using SmartShop.Domain.Interfaces;

namespace SmartShop.Application.Features.PopupBanners.Queries.GetActivePopupBanners;

public class GetActivePopupBannersQueryHandler(IPopupBannerRepository repository)
    : IRequestHandler<GetActivePopupBannersQuery, List<PopupBannerDto>>
{
    public async Task<List<PopupBannerDto>> Handle(
        GetActivePopupBannersQuery request, CancellationToken cancellationToken)
    {
        var popups = await repository.GetActiveAsync(VietnamTime.Now, cancellationToken);
        return popups.Select(PopupBannerDto.From).ToList();
    }
}
