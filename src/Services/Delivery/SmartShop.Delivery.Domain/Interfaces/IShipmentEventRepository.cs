using SmartShop.Delivery.Domain.Entities;

namespace SmartShop.Delivery.Domain.Interfaces;

public interface IShipmentEventRepository
{
    Task AddAsync(ShipmentEvent evt, CancellationToken ct = default);
    Task<List<ShipmentEvent>> GetByShipmentIdAsync(Guid shipmentId, CancellationToken ct = default);
    Task<bool> ExistsByClientEventIdAsync(Guid clientEventId, CancellationToken ct = default);
}
