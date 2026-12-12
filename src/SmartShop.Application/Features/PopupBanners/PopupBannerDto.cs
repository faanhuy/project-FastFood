using SmartShop.Domain.Entities;
using SmartShop.Domain.Enums;

namespace SmartShop.Application.Features.PopupBanners;

public record PopupBannerDto(
    Guid Id,
    string Title,
    string ImageUrl,
    string? TargetUrl,
    DateTime StartsAt,
    DateTime EndsAt,
    bool IsActive,
    int DisplayOrder,
    PopupFrequency Frequency,
    DateTime CreatedAt)
{
    public static PopupBannerDto From(PopupBanner popup) => new(
        popup.Id, popup.Title, popup.ImageUrl, popup.TargetUrl,
        popup.StartsAt, popup.EndsAt, popup.IsActive, popup.DisplayOrder,
        popup.Frequency, popup.CreatedAt);
}
