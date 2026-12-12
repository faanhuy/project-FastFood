using Microsoft.EntityFrameworkCore;
using SmartShop.Delivery.Domain.Entities;
using SmartShop.Delivery.Domain.Enums;
using SmartShop.Delivery.Domain.Interfaces;
using SmartShop.Delivery.Infrastructure.Persistence;

namespace SmartShop.Delivery.Infrastructure.Repositories;

public class OutboxRepository(DeliveryDbContext context) : IOutboxRepository
{
    public async Task AddAsync(OutboxMessage message, CancellationToken ct = default)
        => await context.OutboxMessages.AddAsync(message, ct);

    public async Task<List<OutboxMessage>> GetPendingBatchAsync(int batchSize, CancellationToken ct = default)
        => await context.OutboxMessages
            .Where(m => m.Status == OutboxStatus.Pending)
            .OrderBy(m => m.OccurredAt)
            .Take(batchSize)
            .ToListAsync(ct);

    public void Update(OutboxMessage message) => context.OutboxMessages.Update(message);
}
