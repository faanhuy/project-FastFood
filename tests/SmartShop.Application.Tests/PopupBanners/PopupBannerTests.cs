using FluentAssertions;
using SmartShop.Domain.Common.Exceptions;
using SmartShop.Domain.Entities;
using SmartShop.Domain.Enums;
using Xunit;

namespace SmartShop.Application.Tests.PopupBanners;

public class PopupBannerTests
{
    private static readonly DateTime Start = new(2026, 12, 17, 8, 0, 0);
    private static readonly DateTime End = Start.AddDays(7);

    [Fact]
    public void Create_ValidData_SetsFields()
    {
        var popup = PopupBanner.Create(
            " Khuyến mãi cuối năm ", "/images/popups/promo.png", "/products",
            Start, End, 2, PopupFrequency.OncePerDay);

        popup.Title.Should().Be("Khuyến mãi cuối năm");
        popup.ImageUrl.Should().Be("/images/popups/promo.png");
        popup.TargetUrl.Should().Be("/products");
        popup.DisplayOrder.Should().Be(2);
        popup.Frequency.Should().Be(PopupFrequency.OncePerDay);
        popup.IsActive.Should().BeTrue();
    }

    [Fact]
    public void Create_EndBeforeStart_ThrowsConflict()
    {
        var act = () => PopupBanner.Create(
            "Popup", "/img.png", null, End, Start, 0, PopupFrequency.Always);

        act.Should().Throw<ConflictException>();
    }

    [Fact]
    public void Create_BlankTitle_Throws()
    {
        var act = () => PopupBanner.Create(
            " ", "/img.png", null, Start, End, 0, PopupFrequency.Always);

        act.Should().Throw<ArgumentException>();
    }

    [Fact]
    public void IsEffectiveAt_RespectsWindowAndActiveFlag()
    {
        var popup = PopupBanner.Create(
            "Popup", "/img.png", null, Start, End, 0, PopupFrequency.Always);

        popup.IsEffectiveAt(Start.AddHours(1)).Should().BeTrue();
        popup.IsEffectiveAt(Start.AddDays(-1)).Should().BeFalse();
        popup.IsEffectiveAt(End).Should().BeFalse();

        popup.Deactivate();
        popup.IsEffectiveAt(Start.AddHours(1)).Should().BeFalse();
    }

    [Fact]
    public void Update_NormalizesOptionalTargetUrl()
    {
        var popup = PopupBanner.Create(
            "Popup", "/img.png", "/old", Start, End, 0, PopupFrequency.Always);

        popup.Update("New title", "/new.png", "   ", Start, End, 5, PopupFrequency.OncePerSession);

        popup.Title.Should().Be("New title");
        popup.TargetUrl.Should().BeNull();
        popup.DisplayOrder.Should().Be(5);
    }
}
