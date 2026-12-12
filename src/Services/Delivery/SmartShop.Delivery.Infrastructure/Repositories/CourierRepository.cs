using Microsoft.EntityFrameworkCore;
using SmartShop.Delivery.Domain.Entities;
using SmartShop.Delivery.Domain.Interfaces;
using SmartShop.Delivery.Infrastructure.Persistence;

namespace SmartShop.Delivery.Infrastructure.Repositories;

public class CourierRepository(DeliveryDbContext context) : ICourierRepository
{
    public Task<bool> ExistsByUserIdAsync(Guid userId, CancellationToken ct = default)
        => context.Couriers.AnyAsync(c => c.UserId == userId, ct);

    public Task<Courier?> GetByUserIdAsync(Guid userId, CancellationToken ct = default)
        => context.Couriers
            .AsNoTracking()
            .Include(c => c.Stores)
            .FirstOrDefaultAsync(c => c.UserId == userId, ct);

    // Tracking: command (đổi chi nhánh) sửa entity rồi SaveChanges.
    public Task<Courier?> GetByIdAsync(Guid id, CancellationToken ct = default)
        => context.Couriers
            .Include(c => c.Stores)
            .FirstOrDefaultAsync(c => c.Id == id, ct);

    public async Task AddAsync(Courier courier, CancellationToken ct = default)
        => await context.Couriers.AddAsync(courier, ct);

    // Chỉ đọc để hiển thị → AsNoTracking, không giữ entity trong change tracker.
    public async Task<List<Courier>> GetByStoreAsync(Guid? storeId, CancellationToken ct = default)
    {
        var query = context.Couriers
            .AsNoTracking()
            .Include(c => c.Stores)
            .AsQueryable();

        if (storeId.HasValue)
            query = query.Where(c => c.Stores.Any(s => s.StoreId == storeId.Value));

        return await query.OrderBy(c => c.Name).ToListAsync(ct);
    }

    public async Task<List<Courier>> GetByIdsAsync(
        IReadOnlyCollection<Guid> ids, CancellationToken ct = default)
    {
        if (ids.Count == 0)
            return new List<Courier>();

        var idList = ids.ToList();
        return await context.Couriers
            .AsNoTracking()
            .Include(c => c.Stores)
            .Where(c => idList.Contains(c.Id))
            .ToListAsync(ct);
    }
}
