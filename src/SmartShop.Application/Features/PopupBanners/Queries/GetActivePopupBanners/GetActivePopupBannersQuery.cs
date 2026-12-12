using MediatR;

namespace SmartShop.Application.Features.PopupBanners.Queries.GetActivePopupBanners;

public record GetActivePopupBannersQuery : IRequest<List<PopupBannerDto>>;
