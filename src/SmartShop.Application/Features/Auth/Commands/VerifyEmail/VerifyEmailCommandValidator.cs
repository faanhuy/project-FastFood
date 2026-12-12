using FluentValidation;

namespace SmartShop.Application.Features.Auth.Commands.VerifyEmail;

public class VerifyEmailCommandValidator : AbstractValidator<VerifyEmailCommand>
{
    public VerifyEmailCommandValidator()
    {
        RuleFor(x => x.Email)
            .NotEmpty().WithMessage("validation.email_required")
            .EmailAddress().WithMessage("validation.email_invalid");

        RuleFor(x => x.Code)
            .NotEmpty().WithMessage("validation.otp_required")
            .Matches("^\\d{6}$").WithMessage("validation.otp_format");
    }
}
