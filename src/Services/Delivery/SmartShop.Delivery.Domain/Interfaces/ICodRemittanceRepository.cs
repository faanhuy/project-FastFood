using SmartShop.Delivery.Domain.Entities;

namespace SmartShop.Delivery.Domain.Interfaces;

public interface ICodRemittanceRepository
{
    // Tracking: job/admin sửa entity rồi SaveChanges.
    Task<CodRemittance?> GetAsync(Guid courierId, DateOnly date, CancellationToken ct = default);
    Task<CodRemittance?> GetByIdAsync(Guid id, CancellationToken ct = default);
    Task AddAsync(CodRemittance remittance, CancellationToken ct = default);

    // Danh sách đối soát (chỉ đọc) có lọc + phân trang.
    Task<(List<CodRemittance> Items, int TotalCount)> SearchAsync(
        DateOnly? date,
        Guid? courierId,
        int skip,
        int take,
        CancellationToken ct = default);
}
