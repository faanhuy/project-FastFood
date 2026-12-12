using Microsoft.EntityFrameworkCore;
using SmartShop.Delivery.Domain.Entities;
using SmartShop.Delivery.Domain.Interfaces;
using SmartShop.Delivery.Infrastructure.Persistence;

namespace SmartShop.Delivery.Infrastructure.Repositories;

public class InboxMessageRepository(DeliveryDbContext context) : IInboxMessageRepository
{
    public Task<bool> ExistsAsync(Guid eventId, CancellationToken ct = default)
        => context.InboxMessages.AnyAsync(m => m.Id == eventId, ct);

    public async Task AddAsync(InboxMessage message, CancellationToken ct = default)
        => await context.InboxMessages.AddAsync(message, ct);
}
