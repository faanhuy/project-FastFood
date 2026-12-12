using SmartShop.Delivery.Domain.Entities;

namespace SmartShop.Delivery.Domain.Interfaces;

public interface ICourierRepository
{
    Task<bool> ExistsByUserIdAsync(Guid userId, CancellationToken ct = default);

    // Tìm hồ sơ tài xế theo user đăng nhập (JWT sub) cho API /my.
    Task<Courier?> GetByUserIdAsync(Guid userId, CancellationToken ct = default);
    Task<Courier?> GetByIdAsync(Guid id, CancellationToken ct = default);
    Task AddAsync(Courier courier, CancellationToken ct = default);
    Task<List<Courier>> GetByStoreAsync(Guid? storeId, CancellationToken ct = default);

    // Nạp nhiều courier trong 1 query cho bảng shipment (tránh N+1).
    Task<List<Courier>> GetByIdsAsync(IReadOnlyCollection<Guid> ids, CancellationToken ct = default);
}
