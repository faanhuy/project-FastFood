using MediatR;
using SmartShop.Domain.Interfaces;

namespace SmartShop.Application.Features.Feedback.Queries.GetMyFeedback;

public class GetMyFeedbackQueryHandler(IFeedbackRepository repository)
    : IRequestHandler<GetMyFeedbackQuery, List<FeedbackDto>>
{
    public async Task<List<FeedbackDto>> Handle(
        GetMyFeedbackQuery request, CancellationToken cancellationToken)
    {
        var items = await repository.GetByUserIdAsync(request.UserId, cancellationToken);
        return items.Select(FeedbackDto.From).ToList();
    }
}
