using MediatR;
using SmartShop.Domain.Enums;

namespace SmartShop.Application.Features.Feedback.Commands.UpdateFeedbackStatus;

public record UpdateFeedbackStatusCommand(
    Guid Id,
    FeedbackStatus Status,
    string? AdminNote
) : IRequest<FeedbackDto>;
