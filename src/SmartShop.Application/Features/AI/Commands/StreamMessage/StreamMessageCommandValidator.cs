using FluentValidation;

namespace SmartShop.Application.Features.AI.Commands.StreamMessage;

public class StreamMessageCommandValidator : AbstractValidator<StreamMessageCommand>
{
    public StreamMessageCommandValidator()
    {
        RuleFor(x => x.Message)
            .NotEmpty().WithMessage("validation.chat_message_required")
            .MaximumLength(1000).WithMessage("validation.chat_message_max_length");
    }
}
