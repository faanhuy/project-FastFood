using MediatR;
using SmartShop.Application.Common.Interfaces;
using SmartShop.Application.Common.Models;
using SmartShop.Application.Interfaces;
using SmartShop.Domain.Common.Exceptions;
using SmartShop.Domain.Entities;
using SmartShop.Domain.Enums;
using SmartShop.Domain.Interfaces;

namespace SmartShop.Application.Features.Inventory.Commands.CancelStockReceipt;

public class CancelStockReceiptCommandHandler(
    IStockReceiptRepository receiptRepo,
    IStoreSizeInventoryRepository storeSizeInventoryRepo,
    IStoreInventoryRepository storeInventoryRepo,
    IProductSizeRepository productSizeRepo,
    IStoreStockSyncEmitter stockSyncEmitter,
    IInventoryStockSyncService stockSyncPublisher,
    IUnitOfWork uow)
    : IRequestHandler<CancelStockReceiptCommand, ApiResponse<StockReceiptDto>>
{
    public async Task<ApiResponse<StockReceiptDto>> Handle(CancelStockReceiptCommand request, CancellationToken ct)
    {
        var receipt = await receiptRepo.GetByIdWithItemsAsync(request.Id, ct)
            ?? throw new NotFoundException(nameof(StockReceipt), request.Id);

        if (receipt.Status == ReceiptStatus.Cancelled)
            throw new ConflictException("error.stock_receipt_already_cancelled", null);

        var syncLines = new List<StoreStockSyncLine>();

        if (receipt.Status == ReceiptStatus.Completed)
        {
            foreach (var item in receipt.Items)
            {
                if (item.SizeId.HasValue)
                {
                    var productSizeId = await ResolveProductSizeIdAsync(
                        item.ProductId, item.SizeId.Value, ct);

                    var sizeInventory = await storeSizeInventoryRepo.GetAsync(
                        receipt.StoreId, item.ProductId, productSizeId, ct);

                    if (sizeInventory is not null)
                    {
                        sizeInventory.SetQuantity(sizeInventory.Quantity - item.Quantity);
                        storeSizeInventoryRepo.Update(sizeInventory);
                        syncLines.Add(new StoreStockSyncLine(
                            receipt.StoreId, item.ProductId, productSizeId, sizeInventory.Quantity));
                    }
                }

                var productQuantity = await DecreaseStoreInventoryAsync(
                    receipt.StoreId, item.ProductId, item.Quantity, ct);
                if (productQuantity.HasValue)
                    syncLines.Add(new StoreStockSyncLine(receipt.StoreId, item.ProductId, null, productQuantity.Value));
            }
        }

        await stockSyncEmitter.EmitAsync(syncLines, ct);

        receipt.Cancel();
        receiptRepo.Update(receipt);
        await uow.SaveChangesAsync(ct);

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

    private async Task<int?> DecreaseStoreInventoryAsync(
        Guid storeId, Guid productId, int quantity, CancellationToken ct)
    {
        var inventory = await storeInventoryRepo.GetAsync(storeId, productId, ct);

        if (inventory is null)
            return null;

        inventory.SetQuantity(inventory.Quantity - quantity);
        storeInventoryRepo.Update(inventory);
        return inventory.Quantity;
    }
}
