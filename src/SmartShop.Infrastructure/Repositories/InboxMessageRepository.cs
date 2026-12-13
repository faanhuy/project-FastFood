using Microsoft.EntityFrameworkCore;
using SmartShop.Domain.Entities;
using SmartShop.Domain.Interfaces;
using SmartShop.Infrastructure.Data;

namespace SmartShop.Infrastructure.Repositories;

public class InboxMessageRepository(ApplicationDbContext context) : IInboxMessageRepository
{
    public Task<bool> ExistsAsync(Guid eventId, CancellationToken ct = default)
        => context.InboxMessages.AnyAsync(m => m.Id == eventId, ct);

    public async Task AddAsync(InboxMessage message, CancellationToken ct = default)
        => await context.InboxMessages.AddAsync(message, ct);
}
