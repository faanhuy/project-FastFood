using Microsoft.EntityFrameworkCore;
using SmartShop.Domain.Entities;
using SmartShop.Domain.Enums;
using SmartShop.Domain.Interfaces;
using SmartShop.Infrastructure.Data;

namespace SmartShop.Infrastructure.Repositories;

public class FeedbackRepository(ApplicationDbContext db) : IFeedbackRepository
{
    public async Task<(List<Feedback> Items, int TotalCount)> GetPagedAsync(
        int page, int pageSize,
        FeedbackSource? source = null,
        FeedbackStatus? status = null,
        FeedbackCategory? category = null,
        CancellationToken ct = default)
    {
        var query = db.Feedbacks.AsNoTracking().AsQueryable();

        if (source.HasValue) query = query.Where(f => f.Source == source.Value);
        if (status.HasValue) query = query.Where(f => f.Status == status.Value);
        if (category.HasValue) query = query.Where(f => f.Category == category.Value);

        var totalCount = await query.CountAsync(ct);
        var items = await query
            .OrderByDescending(f => f.CreatedAt)
            .Skip((page - 1) * pageSize)
            .Take(pageSize)
            .ToListAsync(ct);

        return (items, totalCount);
    }

    public async Task<List<Feedback>> GetByUserIdAsync(Guid userId, CancellationToken ct = default)
        => await db.Feedbacks
            .AsNoTracking()
            .Where(f => f.UserId == userId)
            .OrderByDescending(f => f.CreatedAt)
            .ToListAsync(ct);

    public async Task<Feedback?> GetByIdAsync(Guid id, CancellationToken ct = default)
        => await db.Feedbacks.FirstOrDefaultAsync(f => f.Id == id, ct);

    public async Task AddAsync(Feedback feedback, CancellationToken ct = default)
        => await db.Feedbacks.AddAsync(feedback, ct);

    public void Update(Feedback feedback) => db.Feedbacks.Update(feedback);
}
