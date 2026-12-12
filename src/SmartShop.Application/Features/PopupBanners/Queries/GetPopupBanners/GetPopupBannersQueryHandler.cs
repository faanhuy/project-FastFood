using MediatR;
using SmartShop.Domain.Interfaces;

namespace SmartShop.Application.Features.PopupBanners.Queries.GetPopupBanners;

public class GetPopupBannersQueryHandler(IPopupBannerRepository repository)
    : IRequestHandler<GetPopupBannersQuery, List<PopupBannerDto>>
{
    public async Task<List<PopupBannerDto>> Handle(
        GetPopupBannersQuery request, CancellationToken cancellationToken)
    {
        var popups = await repository.GetAllAsync(cancellationToken);
        return popups.Select(PopupBannerDto.From).ToList();
    }
}
