using MediatR;
using SmartShop.Domain.Enums;

namespace SmartShop.Application.Features.PopupBanners.Commands.UpdatePopupBanner;

public record UpdatePopupBannerCommand(
    Guid Id,
    string Title,
    string ImageUrl,
    string? TargetUrl,
    DateTime StartsAt,
    DateTime EndsAt,
    int DisplayOrder,
    PopupFrequency Frequency
) : IRequest<PopupBannerDto>;
