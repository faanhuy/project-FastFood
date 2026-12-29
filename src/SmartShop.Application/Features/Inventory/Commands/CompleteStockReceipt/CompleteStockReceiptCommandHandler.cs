using MediatR;
using SmartShop.Application.Common.Interfaces;
using SmartShop.Application.Common.Models;
using SmartShop.Application.Interfaces;
using SmartShop.Domain.Common.Exceptions;
using SmartShop.Domain.Entities;
using SmartShop.Domain.Enums;
using SmartShop.Domain.Interfaces;

namespace SmartShop.Application.Features.Inventory.Commands.CompleteStockReceipt;

public class CompleteStockReceiptCommandHandler(
    IStockReceiptRepository receiptRepo,
    IStoreSizeInventoryRepository storeSizeInventoryRepo,
    IStoreInventoryRepository storeInventoryRepo,
    IProductSizeRepository productSizeRepo,
    IStoreStockSyncEmitter stockSyncEmitter,
    IInventoryStockSyncService stockSyncPublisher,
    IUnitOfWork uow)
    : IRequestHandler<CompleteStockReceiptCommand, ApiResponse<StockReceiptDto>>
{
    public async Task<ApiResponse<StockReceiptDto>> Handle(CompleteStockReceiptCommand request, CancellationToken ct)
    {
        var receipt = await receiptRepo.GetByIdWithItemsAsync(request.Id, ct)
            ?? throw new NotFoundException(nameof(StockReceipt), request.Id);

        if (receipt.Status != ReceiptStatus.Pending)
            throw new ConflictException("error.stock_receipt_invalid_status", null);

        var sizedItems = receipt.Items
            .Where(item => item.SizeId.HasValue)
            .GroupBy(item => new { item.ProductId, SizeId = item.SizeId!.Value })
            .Select(group => new
            {
                group.Key.ProductId,
                group.Key.SizeId,
                Quantity = group.Sum(item => item.Quantity)
            });

        var syncLines = new List<StoreStockSyncLine>();

        foreach (var item in sizedItems)
        {
            var productSizeId = await ResolveProductSizeIdAsync(
                item.ProductId, item.SizeId, ct);

            var sizeInventory = await storeSizeInventoryRepo.GetAsync(
                receipt.StoreId, item.ProductId, productSizeId, ct);

            if (sizeInventory is null)
            {
                sizeInventory = Domain.Entities.StoreSizeInventory.Create(
                    receipt.StoreId, item.ProductId, productSizeId, item.Quantity);
                await storeSizeInventoryRepo.AddAsync(sizeInventory, ct);
            }
            else
            {
                sizeInventory.SetQuantity(sizeInventory.Quantity + item.Quantity);
                storeSizeInventoryRepo.Update(sizeInventory);
            }

            syncLines.Add(new StoreStockSyncLine(
                receipt.StoreId, item.ProductId, productSizeId, sizeInventory.Quantity));
        }

        var productQuantities = receipt.Items
            .GroupBy(item => item.ProductId)
            .Select(group => new
            {
                ProductId = group.Key,
                Quantity = group.Sum(item => item.Quantity)
            });

        foreach (var item in productQuantities)
        {
            var productQuantity = await IncreaseStoreInventoryAsync(receipt.StoreId, item.ProductId, item.Quantity, ct);
            syncLines.Add(new StoreStockSyncLine(receipt.StoreId, item.ProductId, null, productQuantity));
        }

        await stockSyncEmitter.EmitAsync(syncLines, ct);

        receipt.Complete();
        receiptRepo.Update(receipt);
        await uow.SaveChangesAsync(ct);

        // HTTP sync trực tiếp đến Inventory khi Kafka tắt (cloud free).
        await stockSyncPublisher.SyncAsync(syncLines, ct);

        return ApiResponse<StockReceiptDto>.Ok(StockReceiptDto.From(receipt));
    }

    private async Task<Guid> ResolveProductSizeIdAsync(
        Guid productId, Guid masterSizeId, CancellationToken ct)
    {
        var productSizes = await productSizeRepo.GetByProductIdAsync(productId, ct);
        var productSize = productSizes.FirstOrDefault(ps => ps.SizeId == masterSizeId);

        if (productSize is null)
        {
            throw new InvalidOperationException(
                $"Sản phẩm {productId} chưa được gắn kích thước master {masterSizeId}.");
        }

        return productSize.Id;
    }

    private async Task<int> IncreaseStoreInventoryAsync(
        Guid storeId, Guid productId, int quantity, CancellationToken ct)
    {
        var inventory = await storeInventoryRepo.GetAsync(storeId, productId, ct);

        if (inventory is null)
        {
            inventory = Domain.Entities.StoreInventory.Create(storeId, productId, quantity);
            await storeInventoryRepo.AddAsync(inventory, ct);
            return inventory.Quantity;
        }

        inventory.SetQuantity(inventory.Quantity + quantity);
        storeInventoryRepo.Update(inventory);
        return inventory.Quantity;
    }
}
