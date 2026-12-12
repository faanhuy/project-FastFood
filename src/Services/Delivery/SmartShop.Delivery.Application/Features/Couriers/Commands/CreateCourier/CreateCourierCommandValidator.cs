using FluentValidation;

namespace SmartShop.Delivery.Application.Features.Couriers.Commands.CreateCourier;

public class CreateCourierCommandValidator : AbstractValidator<CreateCourierCommand>
{
    public CreateCourierCommandValidator()
    {
        RuleFor(x => x.UserId)
            .NotEmpty().WithMessage("validation.user_id_invalid");

        RuleFor(x => x.StoreIds)
            .NotEmpty().WithMessage("validation.store_id_invalid")
            .Must(ids => ids.All(id => id != Guid.Empty)).WithMessage("validation.store_id_invalid");

        RuleFor(x => x.Name)
            .NotEmpty().WithMessage("validation.required")
            .MaximumLength(200).WithMessage("validation.max_length");

        RuleFor(x => x.Phone)
            .NotEmpty().WithMessage("validation.required")
            .MaximumLength(20).WithMessage("validation.max_length");

        RuleFor(x => x.Vehicle)
            .MaximumLength(100).WithMessage("validation.max_length");
    }
}
