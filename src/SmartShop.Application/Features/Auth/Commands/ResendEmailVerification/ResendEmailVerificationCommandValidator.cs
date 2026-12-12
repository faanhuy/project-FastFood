using FluentValidation;

namespace SmartShop.Application.Features.Auth.Commands.ResendEmailVerification;

public class ResendEmailVerificationCommandValidator : AbstractValidator<ResendEmailVerificationCommand>
{
    public ResendEmailVerificationCommandValidator()
    {
        RuleFor(x => x.Email)
            .NotEmpty().WithMessage("validation.email_required")
            .EmailAddress().WithMessage("validation.email_invalid");
    }
}
