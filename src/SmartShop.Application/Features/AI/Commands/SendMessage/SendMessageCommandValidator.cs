using FluentValidation;

namespace SmartShop.Application.Features.AI.Commands.SendMessage;

public class SendMessageCommandValidator : AbstractValidator<SendMessageCommand>
{
    public SendMessageCommandValidator()
    {
        RuleFor(x => x.Message)
            .NotEmpty().WithMessage("validation.chat_message_required")
            .MaximumLength(1000).WithMessage("validation.chat_message_max_length");
    }
}
