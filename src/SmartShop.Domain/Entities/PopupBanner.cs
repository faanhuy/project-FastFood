using SmartShop.Domain.Common;
using SmartShop.Domain.Common.Exceptions;
using SmartShop.Domain.Enums;

namespace SmartShop.Domain.Entities;

/// <summary>
/// Popup quảng cáo/khuyến mãi hiển thị khi người dùng vào web lần đầu.
/// Mỗi lần hiển thị chọn ngẫu nhiên 1 popup đang active.
/// </summary>
public class PopupBanner : BaseAuditableEntity
{
    public string Title { get; private set; } = string.Empty;
    public string ImageUrl { get; private set; } = string.Empty;
    public string? TargetUrl { get; private set; }
    public DateTime StartsAt { get; private set; }
    public DateTime EndsAt { get; private set; }
    public bool IsActive { get; private set; }
    public int DisplayOrder { get; private set; }
    public PopupFrequency Frequency { get; private set; }

    private PopupBanner() { }

    public static PopupBanner Create(
        string title,
        string imageUrl,
        string? targetUrl,
        DateTime startsAt,
        DateTime endsAt,
        int displayOrder,
        PopupFrequency frequency)
    {
        ArgumentException.ThrowIfNullOrWhiteSpace(title);
        ArgumentException.ThrowIfNullOrWhiteSpace(imageUrl);

        if (endsAt <= startsAt)
            throw new ConflictException("validation.date_from_before_to", null);

        return new PopupBanner
        {
            Title = title.Trim(),
            ImageUrl = imageUrl.Trim(),
            TargetUrl = string.IsNullOrWhiteSpace(targetUrl) ? null : targetUrl.Trim(),
            StartsAt = startsAt,
            EndsAt = endsAt,
            DisplayOrder = displayOrder,
            Frequency = frequency,
            IsActive = true
        };
    }

    public void Update(
        string title,
        string imageUrl,
        string? targetUrl,
        DateTime startsAt,
        DateTime endsAt,
        int displayOrder,
        PopupFrequency frequency)
    {
        ArgumentException.ThrowIfNullOrWhiteSpace(title);
        ArgumentException.ThrowIfNullOrWhiteSpace(imageUrl);

        if (endsAt <= startsAt)
            throw new ConflictException("validation.date_from_before_to", null);

        Title = title.Trim();
        ImageUrl = imageUrl.Trim();
        TargetUrl = string.IsNullOrWhiteSpace(targetUrl) ? null : targetUrl.Trim();
        StartsAt = startsAt;
        EndsAt = endsAt;
        DisplayOrder = displayOrder;
        Frequency = frequency;
    }

    public void Activate() => IsActive = true;
    public void Deactivate() => IsActive = false;

    public bool IsEffectiveAt(DateTime at) => IsActive && StartsAt <= at && at < EndsAt;
}
