using Microsoft.EntityFrameworkCore;
using SmartShop.Domain.Entities;
using SmartShop.Domain.Interfaces;
using SmartShop.Infrastructure.Data;

namespace SmartShop.Infrastructure.Repositories;

public class SupportConversationRepository(ApplicationDbContext db) : ISupportConversationRepository
{
    public async Task<SupportConversation?> GetByIdAsync(Guid id, bool includeMessages = false, CancellationToken ct = default)
    {
        var query = db.SupportConversations.AsQueryable();
        if (includeMessages)
            query = query.Include(c => c.Messages);

        return await query.FirstOrDefaultAsync(c => c.Id == id, ct);
    }

    public Task<SupportConversation?> GetActiveByCustomerAsync(Guid customerId, CancellationToken ct = default)
    {
        return db.SupportConversations
            .Where(c => c.CustomerId == customerId && c.Status != "Closed")
            .OrderByDescending(c => c.LastMessageAt ?? c.CreatedAt)
            .FirstOrDefaultAsync(ct);
    }

    public Task<SupportConversation?> GetActiveByGuestTokenAsync(string guestToken, CancellationToken ct = default)
    {
        return db.SupportConversations
            .Where(c => c.GuestToken == guestToken && c.Status != "Closed")
            .OrderByDescending(c => c.LastMessageAt ?? c.CreatedAt)
            .FirstOrDefaultAsync(ct);
    }

    public Task<List<SupportConversation>> GetAdminListAsync(string? status, CancellationToken ct = default)
    {
        var query = db.SupportConversations.AsQueryable();
        if (!string.IsNullOrWhiteSpace(status))
            query = query.Where(c => c.Status == status);

        return query
            .OrderByDescending(c => c.LastMessageAt ?? c.CreatedAt)
            .Take(200)
            .ToListAsync(ct);
    }

    public Task<int> GetUnreadForStaffAsync(CancellationToken ct = default)
    {
        return db.SupportConversations
            .Where(c => c.Status != "Closed")
            .SumAsync(c => c.UnreadForStaff, ct);
    }

    public async Task AddAsync(SupportConversation conversation, CancellationToken ct = default)
    {
        await db.SupportConversations.AddAsync(conversation, ct);
    }

    public async Task AddMessageAsync(SupportMessage message, CancellationToken ct = default)
    {
        await db.SupportMessages.AddAsync(message, ct);
    }
}
