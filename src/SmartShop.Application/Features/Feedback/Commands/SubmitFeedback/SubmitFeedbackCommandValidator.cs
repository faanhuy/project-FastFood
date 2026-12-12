using FluentValidation;
using SmartShop.Domain.Enums;

namespace SmartShop.Application.Features.Feedback.Commands.SubmitFeedback;

public class SubmitFeedbackCommandValidator : AbstractValidator<SubmitFeedbackCommand>
{
    public SubmitFeedbackCommandValidator()
    {
        RuleFor(x => x.Message)
            .NotEmpty().WithMessage("validation.feedback_message_required")
            .MinimumLength(10).WithMessage("validation.feedback_message_too_short")
            .MaximumLength(2000).WithMessage("validation.feedback_message_too_long");

        RuleFor(x => x.Subject)
            .MaximumLength(200);

        RuleFor(x => x.Rating)
            .InclusiveBetween(1, 5).When(x => x.Rating.HasValue)
            .WithMessage("validation.feedback_rating_range");

        RuleFor(x => x.Category)
            .Must((command, category) => FeedbackCategoryRules.IsValid(command.Source, category))
            .WithMessage("validation.feedback_category_invalid");

        RuleFor(x => x.ContactEmail)
            .EmailAddress().When(x => !string.IsNullOrWhiteSpace(x.ContactEmail))
            .WithMessage("validation.email_invalid");

        RuleFor(x => x.ContactEmail)
            .NotEmpty().WithMessage("validation.feedback_email_required")
            .When(x => x.UserId is null);

        RuleFor(x => x.UserId)
            .NotEmpty().WithMessage("validation.feedback_login_required")
            .When(x => x.Source == FeedbackSource.DriverApp);
    }
}
