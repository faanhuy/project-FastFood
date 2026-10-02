using Microsoft.EntityFrameworkCore;
using SmartShop.Inventory.Domain.Entities;
using SmartShop.Inventory.Domain.Interfaces;
using SmartShop.Inventory.Infrastructure.Persistence;

namespace SmartShop.Inventory.Infrastructure.Repositories;

public class ProcessedIntegrationEventRepository(InventoryDbContext context) : IProcessedIntegrationEventRepository
{
    public Task<bool> ExistsAsync(Guid eventId, CancellationToken ct = default)
        => context.ProcessedIntegrationEvents.AnyAsync(e => e.Id == eventId, ct);

    public async Task AddAsync(ProcessedIntegrationEvent processed, CancellationToken ct = default)
        => await context.ProcessedIntegrationEvents.AddAsync(processed, ct);
}
