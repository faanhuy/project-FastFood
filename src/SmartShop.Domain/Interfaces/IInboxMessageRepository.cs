using SmartShop.Domain.Entities;

namespace SmartShop.Domain.Interfaces;

/// <summary>
/// Inbox chống xử lý trùng integration event (Kafka giao "ít nhất một lần").
/// </summary>
public interface IInboxMessageRepository
{
    Task<bool> ExistsAsync(Guid eventId, CancellationToken ct = default);
    Task AddAsync(InboxMessage message, CancellationToken ct = default);
}
