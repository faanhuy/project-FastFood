using FluentValidation;

namespace SmartShop.Delivery.Application.Features.Couriers.Commands.UpdateCourierStores;

public class UpdateCourierStoresCommandValidator : AbstractValidator<UpdateCourierStoresCommand>
{
    public UpdateCourierStoresCommandValidator()
    {
        RuleFor(x => x.CourierId)
            .NotEmpty().WithMessage("validation.courier_id_invalid");

        RuleFor(x => x.StoreIds)
            .NotEmpty().WithMessage("validation.store_id_invalid")
            .Must(ids => ids.All(id => id != Guid.Empty)).WithMessage("validation.store_id_invalid");
    }
}
