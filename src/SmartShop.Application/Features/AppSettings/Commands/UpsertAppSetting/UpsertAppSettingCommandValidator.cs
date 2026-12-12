using System.Globalization;
using FluentValidation;

namespace SmartShop.Application.Features.AppSettings.Commands.UpsertAppSetting;

public class UpsertAppSettingCommandValidator : AbstractValidator<UpsertAppSettingCommand>
{
    private static readonly string[] AllowedTypes = ["text", "number", "boolean"];

    public UpsertAppSettingCommandValidator()
    {
        RuleFor(x => x.Key)
            .NotEmpty().WithMessage("validation.required")
            .MaximumLength(100).WithMessage("validation.max_length")
            // Khớp quy ước key hiện tại: AI:Search:TopN, FileStorage:LocalUrlPrefix...
            .Matches("^[A-Za-z0-9_.:-]+$").WithMessage("validation.invalid_format");

        RuleFor(x => x.Value)
            .NotNull().WithMessage("validation.required")
            .MaximumLength(1000).WithMessage("validation.max_length");

        RuleFor(x => x.DataType)
            .Must(type => AllowedTypes.Contains(type))
            .WithMessage("validation.invalid_format");

        RuleFor(x => x.Value)
            .Must((command, value) => command.DataType != "number" ||
                decimal.TryParse(value, NumberStyles.Any, CultureInfo.InvariantCulture, out _))
            .WithMessage("validation.invalid_format")
            .Must((command, value) => command.DataType != "boolean" || bool.TryParse(value, out _))
            .WithMessage("validation.invalid_format");

        RuleFor(x => x.Description)
            .MaximumLength(500).WithMessage("validation.max_length");
    }
}
