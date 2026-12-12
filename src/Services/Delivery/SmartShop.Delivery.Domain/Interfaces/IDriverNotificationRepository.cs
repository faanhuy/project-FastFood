using SmartShop.Delivery.Domain.Entities;

namespace SmartShop.Delivery.Domain.Interfaces;

public interface IDriverNotificationRepository
{
    Task AddAsync(DriverNotification notification, CancellationToken ct = default);

    // App tài xế chỉ cần N thông báo mới nhất; lọc ở DB thay vì tải cả lịch sử.
    Task<List<DriverNotification>> GetByUserIdAsync(
        Guid userId, int take, CancellationToken ct = default);

    Task<List<DriverNotification>> GetUnreadByUserIdAsync(
        Guid userId, CancellationToken ct = default);

    Task<int> CountUnreadAsync(Guid userId, CancellationToken ct = default);

    // Tracking: command đánh dấu đã đọc sửa entity rồi SaveChanges.
    Task<DriverNotification?> GetByIdAsync(Guid id, CancellationToken ct = default);
}
