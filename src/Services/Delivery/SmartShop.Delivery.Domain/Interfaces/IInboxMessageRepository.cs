using SmartShop.Delivery.Domain.Entities;

namespace SmartShop.Delivery.Domain.Interfaces;

public interface IInboxMessageRepository
{
    Task<bool> ExistsAsync(Guid eventId, CancellationToken ct = default);
    Task AddAsync(InboxMessage message, CancellationToken ct = default);
}
