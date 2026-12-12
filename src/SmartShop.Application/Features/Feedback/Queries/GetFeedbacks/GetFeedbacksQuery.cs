using MediatR;
using SmartShop.Domain.Enums;
using SmartShop.Domain.Interfaces;

namespace SmartShop.Application.Features.Feedback.Queries.GetFeedbacks;

public record GetFeedbacksQuery(
    int Page = 1,
    int PageSize = 20,
    FeedbackSource? Source = null,
    FeedbackStatus? Status = null,
    FeedbackCategory? Category = null
) : IRequest<PagedResult<FeedbackDto>>;
