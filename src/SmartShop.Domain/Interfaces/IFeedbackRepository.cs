using SmartShop.Domain.Entities;
using SmartShop.Domain.Enums;

namespace SmartShop.Domain.Interfaces;

public interface IFeedbackRepository
{
    Task<(List<Feedback> Items, int TotalCount)> GetPagedAsync(
        int page, int pageSize,
        FeedbackSource? source = null,
        FeedbackStatus? status = null,
        FeedbackCategory? category = null,
        CancellationToken ct = default);

    Task<List<Feedback>> GetByUserIdAsync(Guid userId, CancellationToken ct = default);
    Task<Feedback?> GetByIdAsync(Guid id, CancellationToken ct = default);
    Task AddAsync(Feedback feedback, CancellationToken ct = default);
    void Update(Feedback feedback);
}
