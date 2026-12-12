using MediatR;

namespace SmartShop.Application.Features.PopupBanners.Commands.TogglePopupBanner;

public record TogglePopupBannerCommand(Guid Id) : IRequest<PopupBannerDto>;
