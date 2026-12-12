using MediatR;

namespace SmartShop.Application.Features.Feedback.Queries.GetMyFeedback;

public record GetMyFeedbackQuery(Guid UserId) : IRequest<List<FeedbackDto>>;
