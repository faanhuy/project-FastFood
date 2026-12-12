using Microsoft.EntityFrameworkCore;
using SmartShop.Delivery.Domain.Entities;
using SmartShop.Delivery.Domain.Interfaces;
using SmartShop.Delivery.Infrastructure.Persistence;

namespace SmartShop.Delivery.Infrastructure.Repositories;

public class DriverNotificationRepository(DeliveryDbContext context) : IDriverNotificationRepository
{
    public async Task AddAsync(DriverNotification notification, CancellationToken ct = default)
        => await context.DriverNotifications.AddAsync(notification, ct);

    // Chỉ đọc để hiển thị → AsNoTracking; mới nhất trước.
    public Task<List<DriverNotification>> GetByUserIdAsync(
        Guid userId, int take, CancellationToken ct = default)
        => context.DriverNotifications
            .AsNoTracking()
            .Where(n => n.UserId == userId)
            .OrderByDescending(n => n.CreatedAt)
            .Take(take)
            .ToListAsync(ct);

    // Tracking: command mark-all sửa từng entity rồi SaveChanges.
    public Task<List<DriverNotification>> GetUnreadByUserIdAsync(
        Guid userId, CancellationToken ct = default)
        => context.DriverNotifications
            .Where(n => n.UserId == userId && !n.IsRead)
            .ToListAsync(ct);

    public Task<int> CountUnreadAsync(Guid userId, CancellationToken ct = default)
        => context.DriverNotifications.CountAsync(n => n.UserId == userId && !n.IsRead, ct);

    public Task<DriverNotification?> GetByIdAsync(Guid id, CancellationToken ct = default)
        => context.DriverNotifications.FirstOrDefaultAsync(n => n.Id == id, ct);
}
