using Microsoft.EntityFrameworkCore;
using SmartShop.Delivery.Application.Common.Interfaces;
using SmartShop.Delivery.Domain.Common.Exceptions;

namespace SmartShop.Delivery.Infrastructure.Persistence;

public class UnitOfWork(DeliveryDbContext context) : IUnitOfWork
{
    public async Task<int> SaveChangesAsync(CancellationToken ct = default)
    {
        try
        {
            return await context.SaveChangesAsync(ct);
        }
        catch (DbUpdateConcurrencyException)
        {
            // Phải Clear tracker để lần thử lại (nếu có) tải lại dữ liệu mới thay vì dùng entity đã lệch
            context.ChangeTracker.Clear();
            throw new ConcurrencyException("Shipment was modified by another request.");
        }
    }
}
