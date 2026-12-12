using FluentValidation;

namespace SmartShop.Application.Features.PopupBanners.Commands.CreatePopupBanner;

public class CreatePopupBannerCommandValidator : AbstractValidator<CreatePopupBannerCommand>
{
    public CreatePopupBannerCommandValidator()
    {
        RuleFor(x => x.Title)
            .NotEmpty().WithMessage("validation.popup_title_required")
            .MaximumLength(200);

        RuleFor(x => x.ImageUrl)
            .NotEmpty().WithMessage("validation.popup_image_required")
            .MaximumLength(500);

        RuleFor(x => x.TargetUrl)
            .MaximumLength(500);

        RuleFor(x => x.EndsAt)
            .GreaterThan(x => x.StartsAt).WithMessage("validation.date_from_before_to");

        RuleFor(x => x.DisplayOrder)
            .GreaterThanOrEqualTo(0);
    }
}
