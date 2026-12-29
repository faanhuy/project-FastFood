using SmartShop.Application.Common.Interfaces;
using SmartShop.Domain.Interfaces;

namespace SmartShop.Infrastructure.Services;

public sealed class NoOpInventoryStockSyncService : IInventoryStockSyncService
{
    public Task SyncAsync(IReadOnlyList<StoreStockSyncLine> lines, CancellationToken ct = default) =>
        Task.CompletedTask;
}
