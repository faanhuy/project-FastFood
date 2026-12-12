using MediatR;

namespace SmartShop.Application.Features.PopupBanners.Queries.GetPopupBanners;

public record GetPopupBannersQuery : IRequest<List<PopupBannerDto>>;
