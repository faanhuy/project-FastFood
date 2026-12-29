using SmartShop.Contracts.Events;
using SmartShop.Delivery.Application.Common.Interfaces;

namespace SmartShop.Delivery.Infrastructure.Services;

public sealed class NoOpCoreShipmentStatusSyncService : ICoreShipmentStatusSyncService
{
    public Task SyncAsync(ShipmentStatusChangedIntegrationEvent evt, CancellationToken ct = default) =>
        Task.CompletedTask;
}
