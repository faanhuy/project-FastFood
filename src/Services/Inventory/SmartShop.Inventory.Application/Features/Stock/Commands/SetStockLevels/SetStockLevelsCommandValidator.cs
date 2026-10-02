using FluentValidation;

namespace SmartShop.Inventory.Application.Features.Stock.Commands.SetStockLevels;

public class SetStockLevelsCommandValidator : AbstractValidator<SetStockLevelsCommand>
{
    public SetStockLevelsCommandValidator()
    {
        RuleFor(x => x.EventId)
            .NotEmpty().WithMessage("validation.required");
        RuleFor(x => x.Lines)
            .NotEmpty().WithMessage("validation.required");

        RuleForEach(x => x.Lines).ChildRules(line =>
        {
            line.RuleFor(l => l.StoreId).NotEmpty().WithMessage("validation.store_id_invalid");
            line.RuleFor(l => l.ProductId).NotEmpty().WithMessage("validation.product_id_invalid");
            line.RuleFor(l => l.Quantity).GreaterThanOrEqualTo(0).WithMessage("validation.inventory_non_negative");
        });
    }
}
