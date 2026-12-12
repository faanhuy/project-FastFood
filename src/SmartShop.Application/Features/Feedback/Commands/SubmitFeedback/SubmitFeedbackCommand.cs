using MediatR;
using SmartShop.Domain.Enums;

namespace SmartShop.Application.Features.Feedback.Commands.SubmitFeedback;

public record SubmitFeedbackCommand(
    Guid? UserId,
    FeedbackSource Source,
    FeedbackCategory Category,
    string? Subject,
    string Message,
    int? Rating,
    string? ContactEmail,
    string? ContactPhone,
    Guid? OrderId,
    Guid? ShipmentId,
    string? PageUrl
) : IRequest<FeedbackDto>;
