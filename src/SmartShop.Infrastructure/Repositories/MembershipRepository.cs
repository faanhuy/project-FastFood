using Microsoft.EntityFrameworkCore;
using SmartShop.Domain.Entities;
using SmartShop.Domain.Enums;
using SmartShop.Domain.Interfaces;
using SmartShop.Infrastructure.Data;

namespace SmartShop.Infrastructure.Repositories;

public class MembershipRepository(ApplicationDbContext context) : IMembershipRepository
{
    public Task<MembershipSpendEntry?> GetSpendEntryAsync(
        Guid orderId, MembershipSpendType type, CancellationToken ct = default)
        => context.MembershipSpendEntries
            .AsNoTracking()
            .FirstOrDefaultAsync(e => e.OrderId == orderId && e.Type == type, ct);

    public async Task<decimal> GetEarnedSpendByOrderAsync(Guid orderId, CancellationToken ct = default)
        => await context.MembershipSpendEntries
            .Where(e => e.OrderId == orderId && e.Type == MembershipSpendType.Earn)
            .SumAsync(e => (decimal?)e.Amount, ct) ?? 0m;

    public async Task<decimal> GetTotalSpendByUserAsync(Guid userId, CancellationToken ct = default)
        => await context.MembershipSpendEntries
            .Where(e => e.UserId == userId)
            .SumAsync(e => (decimal?)e.Amount, ct) ?? 0m;

    public async Task AddSpendEntryAsync(MembershipSpendEntry entry, CancellationToken ct = default)
        => await context.MembershipSpendEntries.AddAsync(entry, ct);

    public Task<List<MembershipSpendEntry>> GetSpendEntriesByUserAsync(Guid userId, CancellationToken ct = default)
        => context.MembershipSpendEntries
            .AsNoTracking()
            .Where(e => e.UserId == userId)
            .OrderByDescending(e => e.CreatedAt)
            .ToListAsync(ct);
}
