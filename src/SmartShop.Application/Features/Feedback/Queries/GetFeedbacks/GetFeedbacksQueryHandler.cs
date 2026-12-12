using MediatR;
using SmartShop.Domain.Interfaces;

namespace SmartShop.Application.Features.Feedback.Queries.GetFeedbacks;

public class GetFeedbacksQueryHandler(IFeedbackRepository repository)
    : IRequestHandler<GetFeedbacksQuery, PagedResult<FeedbackDto>>
{
    public async Task<PagedResult<FeedbackDto>> Handle(
        GetFeedbacksQuery request, CancellationToken cancellationToken)
    {
        var (items, totalCount) = await repository.GetPagedAsync(
            request.Page, request.PageSize,
            request.Source, request.Status, request.Category,
            cancellationToken);

        return new PagedResult<FeedbackDto>(
            items.Select(FeedbackDto.From).ToList(),
            totalCount,
            request.Page,
            request.PageSize);
    }
}
