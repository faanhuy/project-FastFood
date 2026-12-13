using Microsoft.EntityFrameworkCore;
using SmartShop.Domain.Entities;
using SmartShop.Domain.Interfaces;
using SmartShop.Infrastructure.Data;

namespace SmartShop.Infrastructure.Repositories;

public class PopupBannerRepository(ApplicationDbContext db) : IPopupBannerRepository
{
    public async Task<List<PopupBanner>> GetActiveAsync(DateTime at, CancellationToken ct = default)
    {
        return await db.PopupBanners
            .AsNoTracking()
            .Where(p => p.IsActive && p.StartsAt <= at && p.EndsAt > at)
            .OrderBy(p => p.DisplayOrder)
            .ThenByDescending(p => p.CreatedAt)
            .ToListAsync(ct);
    }

    public async Task<List<PopupBanner>> GetAllAsync(CancellationToken ct = default)
    {
        return await db.PopupBanners
            .AsNoTracking()
            .OrderBy(p => p.DisplayOrder)
            .ThenByDescending(p => p.CreatedAt)
            .ToListAsync(ct);
    }

    public async Task<PopupBanner?> GetByIdAsync(Guid id, CancellationToken ct = default)
        => await db.PopupBanners.FirstOrDefaultAsync(p => p.Id == id, ct);

    public async Task AddAsync(PopupBanner popup, CancellationToken ct = default)
        => await db.PopupBanners.AddAsync(popup, ct);

    public void Update(PopupBanner popup) => db.PopupBanners.Update(popup);

    public void Remove(PopupBanner popup) => db.PopupBanners.Remove(popup);
}
