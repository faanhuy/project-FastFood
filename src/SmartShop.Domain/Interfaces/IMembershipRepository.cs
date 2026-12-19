using SmartShop.Domain.Entities;
using SmartShop.Domain.Enums;

namespace SmartShop.Domain.Interfaces;

/// <summary>Bút toán chi tiêu phục vụ tính hạng thành viên và đối soát.</summary>
public interface IMembershipRepository
{
    Task<MembershipSpendEntry?> GetSpendEntryAsync(Guid orderId, MembershipSpendType type, CancellationToken ct = default);
    Task<decimal> GetEarnedSpendByOrderAsync(Guid orderId, CancellationToken ct = default);
    Task<decimal> GetTotalSpendByUserAsync(Guid userId, CancellationToken ct = default);
    Task AddSpendEntryAsync(MembershipSpendEntry entry, CancellationToken ct = default);
    Task<List<MembershipSpendEntry>> GetSpendEntriesByUserAsync(Guid userId, CancellationToken ct = default);
}
