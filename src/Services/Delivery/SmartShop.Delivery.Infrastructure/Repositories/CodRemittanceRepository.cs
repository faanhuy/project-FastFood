using Microsoft.EntityFrameworkCore;
using SmartShop.Delivery.Domain.Entities;
using SmartShop.Delivery.Domain.Interfaces;
using SmartShop.Delivery.Infrastructure.Persistence;

namespace SmartShop.Delivery.Infrastructure.Repositories;

public class CodRemittanceRepository(DeliveryDbContext context) : ICodRemittanceRepository
{
    // Tracking: job tổng hợp/admin xác nhận sửa entity rồi SaveChanges.
    public Task<CodRemittance?> GetAsync(Guid courierId, DateOnly date, CancellationToken ct = default)
        => context.CodRemittances
            .FirstOrDefaultAsync(r => r.CourierId == courierId && r.Date == date, ct);

    public Task<CodRemittance?> GetByIdAsync(Guid id, CancellationToken ct = default)
        => context.CodRemittances.FirstOrDefaultAsync(r => r.Id == id, ct);

    public async Task AddAsync(CodRemittance remittance, CancellationToken ct = default)
        => await context.CodRemittances.AddAsync(remittance, ct);

    public async Task<(List<CodRemittance> Items, int TotalCount)> SearchAsync(
        DateOnly? date,
        Guid? courierId,
        int skip,
        int take,
        CancellationToken ct = default)
    {
        var query = context.CodRemittances.AsNoTracking();

        if (date.HasValue)
            query = query.Where(r => r.Date == date.Value);

        if (courierId.HasValue)
            query = query.Where(r => r.CourierId == courierId.Value);

        var totalCount = await query.CountAsync(ct);

        var items = await query
            .OrderByDescending(r => r.Date)
            .ThenBy(r => r.CourierId)
            .Skip(skip)
            .Take(take)
            .ToListAsync(ct);

        return (items, totalCount);
    }
}
