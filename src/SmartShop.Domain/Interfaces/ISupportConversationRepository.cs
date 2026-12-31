using SmartShop.Domain.Entities;

namespace SmartShop.Domain.Interfaces;

public interface ISupportConversationRepository
{
    Task<SupportConversation?> GetByIdAsync(Guid id, bool includeMessages = false, CancellationToken ct = default);
    Task<SupportConversation?> GetActiveByCustomerAsync(Guid customerId, CancellationToken ct = default);
    Task<SupportConversation?> GetActiveByGuestTokenAsync(string guestToken, CancellationToken ct = default);
    Task<List<SupportConversation>> GetAdminListAsync(string? status, CancellationToken ct = default);
    Task<int> GetUnreadForStaffAsync(CancellationToken ct = default);
    Task AddAsync(SupportConversation conversation, CancellationToken ct = default);
    Task AddMessageAsync(SupportMessage message, CancellationToken ct = default);
}
