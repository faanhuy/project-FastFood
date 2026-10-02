using SmartShop.Inventory.Domain.Entities;

namespace SmartShop.Inventory.Domain.Interfaces;

public interface IProcessedIntegrationEventRepository
{
    Task<bool> ExistsAsync(Guid eventId, CancellationToken ct = default);
    Task AddAsync(ProcessedIntegrationEvent processed, CancellationToken ct = default);
}
