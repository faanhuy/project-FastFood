using FluentValidation;

namespace SmartShop.Application.Features.Combos.Commands.CreateCombo;

public class CreateComboCommandValidator : AbstractValidator<CreateComboCommand>
{
    public CreateComboCommandValidator()
    {
        RuleFor(x => x.Name)
            .NotEmpty().WithMessage("validation.combo_name_required")
            .MaximumLength(200);

        RuleFor(x => x.Title)
            .NotEmpty().WithMessage("validation.combo_title_required")
            .MaximumLength(200);

        // Combo.Create yêu cầu imageUrl bắt buộc — thiếu nó sẽ ném ArgumentException (500).
        RuleFor(x => x.ImageUrl)
            .NotEmpty().WithMessage("validation.combo_image_required")
            .MaximumLength(500);

        RuleFor(x => x.SalePrice)
            .GreaterThan(0).WithMessage("validation.price_positive");

        RuleFor(x => x.EndsAt)
            .GreaterThan(x => x.StartsAt).WithMessage("validation.date_from_before_to")
            .When(x => x.EndsAt.HasValue);
    }
}
