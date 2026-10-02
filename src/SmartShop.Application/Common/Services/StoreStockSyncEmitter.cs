using System.Text.Json;
using SmartShop.Application.Common.Interfaces;
using SmartShop.Contracts.Events;
using SmartShop.Domain.Entities;
using SmartShop.Domain.Interfaces;

namespace SmartShop.Application.Common.Services;

public class StoreStockSyncEmitter(
    IProductRepository productRepository,
    IOutboxRepository outboxRepository) : IStoreStockSyncEmitter
{
    public async Task EmitAsync(IReadOnlyCollection<StoreStockSyncLine> lines, CancellationToken ct = default)
    {
        if (lines.Count == 0)
            return;

        // SKU chỉ dùng khi Inventory phải tạo dòng mới; theo quy ước seed của Inventory SKU là slug sản phẩm.
        var productIds = lines.Select(l => l.ProductId).Distinct().ToList();
        var slugs = (await productRepository.GetByIdsAsync(productIds, ct))
            .ToDictionary(p => p.Id, p => p.Slug);

        var eventLines = lines
            .Select(l => new StoreStockLine(
                l.StoreId,
                l.ProductId,
                l.SizeId,
                slugs.TryGetValue(l.ProductId, out var slug) && !string.IsNullOrWhiteSpace(slug)
                    ? slug
                    : $"auto-{l.ProductId:N}",
                l.Quantity))
            .ToList();

        var now = DateTime.UtcNow;
        var integrationEvent = new StoreStockChangedIntegrationEvent(Guid.NewGuid(), now, eventLines);

        await outboxRepository.AddAsync(
            OutboxMessage.Create(
                nameof(StoreStockChangedIntegrationEvent),
                eventLines[0].StoreId.ToString(),
                JsonSerializer.Serialize(integrationEvent),
                now),
            ct);
    }
}
