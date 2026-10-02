using SmartShop.Application.Common.Interfaces;
using SmartShop.Domain.Entities;
using SmartShop.Domain.Enums;
using SmartShop.Domain.Interfaces;

namespace SmartShop.Application.Services;

public class OrderStockRestorer(
    IStoreInventoryRepository storeInventoryRepository,
    IStoreSizeInventoryRepository storeSizeInventoryRepository) : IOrderStockRestorer
{
    public async Task RestoreCoreStockAsync(Order order, CancellationToken ct = default)
    {
        if (!order.StoreId.HasValue)
            return;

        var storeId = order.StoreId.Value;
        foreach (var item in order.Items)
        {
            if (item.ItemType == CartItemType.Product)
                await RestoreProductItemStockAsync(storeId, item, ct);
            else if (item.ItemType == CartItemType.Combo)
                await RestoreComboItemStockAsync(storeId, item, ct);
        }
    }

    private async Task RestoreProductItemStockAsync(Guid storeId, OrderItem item, CancellationToken ct)
    {
        if (item.SizeId.HasValue)
        {
            var sizeInv = await storeSizeInventoryRepository.GetAsync(
                storeId, item.ProductId!.Value, item.SizeId.Value, ct);

            if (sizeInv is not null)
            {
                sizeInv.RestoreStock(item.Quantity);
                storeSizeInventoryRepository.Update(sizeInv);
            }
        }

        await RestoreStoreInventoryAsync(storeId, item.ProductId!.Value, item.Quantity, ct);
    }

    private async Task RestoreComboItemStockAsync(Guid storeId, OrderItem item, CancellationToken ct)
    {
        foreach (var c in item.Components)
        {
            if (c.SizeId.HasValue)
            {
                var sizeInv = await storeSizeInventoryRepository.GetAsync(
                    storeId, c.ProductId, c.SizeId.Value, ct);

                if (sizeInv is not null)
                {
                    sizeInv.RestoreStock(c.TotalQuantity);
                    storeSizeInventoryRepository.Update(sizeInv);
                }
            }

            await RestoreStoreInventoryAsync(storeId, c.ProductId, c.TotalQuantity, ct);
        }
    }

    private async Task RestoreStoreInventoryAsync(Guid storeId, Guid productId, int quantity, CancellationToken ct)
    {
        var inventory = await storeInventoryRepository.GetByStoreAndProductAsync(storeId, productId, ct);

        if (inventory is null)
        {
            inventory = StoreInventory.Create(storeId, productId, quantity);
            await storeInventoryRepository.AddAsync(inventory, ct);
            return;
        }

        inventory.RestoreStock(quantity);
        storeInventoryRepository.Update(inventory);
    }
}
