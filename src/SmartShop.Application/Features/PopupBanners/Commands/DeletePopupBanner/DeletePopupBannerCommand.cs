using MediatR;

namespace SmartShop.Application.Features.PopupBanners.Commands.DeletePopupBanner;

public record DeletePopupBannerCommand(Guid Id) : IRequest<bool>;
