using SmartShop.Domain.Entities;

namespace SmartShop.Domain.Interfaces;

public interface IPopupBannerRepository
{
    Task<List<PopupBanner>> GetActiveAsync(DateTime at, CancellationToken ct = default);
    Task<List<PopupBanner>> GetAllAsync(CancellationToken ct = default);
    Task<PopupBanner?> GetByIdAsync(Guid id, CancellationToken ct = default);
    Task AddAsync(PopupBanner popup, CancellationToken ct = default);
    void Update(PopupBanner popup);
    void Remove(PopupBanner popup);
}
