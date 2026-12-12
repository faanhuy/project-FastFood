using Microsoft.EntityFrameworkCore;
using SmartShop.Delivery.Domain.Entities;
using SmartShop.Delivery.Domain.Interfaces;
using SmartShop.Delivery.Infrastructure.Persistence;

namespace SmartShop.Delivery.Infrastructure.Repositories;

public class ShipmentEventRepository(DeliveryDbContext context) : IShipmentEventRepository
{
    public async Task AddAsync(ShipmentEvent evt, CancellationToken ct = default)
        => await context.ShipmentEvents.AddAsync(evt, ct);

    // Chỉ đọc timeline → AsNoTracking.
    public async Task<List<ShipmentEvent>> GetByShipmentIdAsync(Guid shipmentId, CancellationToken ct = default)
        => await context.ShipmentEvents
            .AsNoTracking()
            .Where(e => e.ShipmentId == shipmentId)
            .OrderBy(e => e.OccurredAt)
            .ToListAsync(ct);

    public Task<bool> ExistsByClientEventIdAsync(Guid clientEventId, CancellationToken ct = default)
        => context.ShipmentEvents.AnyAsync(e => e.ClientEventId == clientEventId, ct);
}
