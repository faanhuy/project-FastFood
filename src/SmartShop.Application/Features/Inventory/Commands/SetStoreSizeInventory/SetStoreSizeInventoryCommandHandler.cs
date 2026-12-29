using MediatR;
using SmartShop.Application.Common.Interfaces;
using SmartShop.Application.Common.Models;
using SmartShop.Application.Interfaces;
using SmartShop.Domain.Common.Exceptions;
using SmartShop.Domain.Entities;
using SmartShop.Domain.Interfaces;

namespace SmartShop.Application.Features.Inventory.Commands.SetStoreSizeInventory;

public class SetStoreSizeInventoryCommandHandler(
    IStoreRepository storeRepository,
    IProductSizeRepository productSizeRepository,
    IStoreSizeInventoryRepository storeSizeInventoryRepository,
    IStoreInventoryRepository storeInventoryRepository,
    IStoreStockSyncEmitter stockSyncEmitter,
    IInventoryStockSyncService stockSyncPublisher,
    IUnitOfWork unitOfWork)
    : IRequestHandler<SetStoreSizeInventoryCommand, ApiResponse<bool>>
{
    public async Task<ApiResponse<bool>> Handle(
        SetStoreSizeInventoryCommand request, CancellationToken cancellationToken)
    {
        if (request.Quantity < 0)
            throw new ConflictException("validation.inventory_non_negative", null);

        _ = await storeRepository.GetByIdAsync(request.StoreId, cancellationToken)
            ?? throw new NotFoundException(nameof(Store), request.StoreId);

        _ = await productSizeRepository.GetByIdAsync(request.SizeId, cancellationToken)
            ?? throw new NotFoundException(nameof(ProductSize), request.SizeId);

        var inventory = await storeSizeInventoryRepository.GetAsync(
            request.StoreId, request.ProductId, request.SizeId, cancellationToken);
        var previousQuantity = inventory?.Quantity ?? 0;

        if (inventory is null)
        {
            inventory = StoreSizeInventory.Create(
                request.StoreId, request.ProductId, request.SizeId, request.Quantity);
            await storeSizeInventoryRepository.AddAsync(inventory, cancellationToken);
        }
        else
        {
            inventory.SetQuantity(request.Quantity);
            storeSizeInventoryRepository.Update(inventory);
        }

        var productQuantity = await AdjustStoreInventoryAsync(
            request.StoreId,
            request.ProductId,
            request.Quantity - previousQuantity,
            cancellationToken);

        // Dòng size + dòng tổng của sản phẩm (nếu đổi) cùng đi trong 1 event để Inventory không thấy trạng thái lệch.
        var syncLines = new List<StoreStockSyncLine>
        {
            new(request.StoreId, request.ProductId, request.SizeId, request.Quantity)
        };
        if (productQuantity.HasValue)
            syncLines.Add(new(request.StoreId, request.ProductId, null, productQuantity.Value));

        await stockSyncEmitter.EmitAsync(syncLines, cancellationToken);

        await unitOfWork.SaveChangesAsync(cancellationToken);

        await stockSyncPublisher.SyncAsync(syncLines, cancellationToken);

        return ApiResponse<bool>.Ok(true);
    }

    /// <returns>Tồn cấp sản phẩm sau khi chỉnh; null khi không có thay đổi.</returns>
    private async Task<int?> AdjustStoreInventoryAsync(
        Guid storeId, Guid productId, int delta, CancellationToken cancellationToken)
    {
        if (delta == 0)
            return null;

        var inventory = await storeInventoryRepository.GetAsync(storeId, productId, cancellationToken);

        if (inventory is null)
        {
            inventory = StoreInventory.Create(storeId, productId, Math.Max(0, delta));
            await storeInventoryRepository.AddAsync(inventory, cancellationToken);
            return inventory.Quantity;
        }

        inventory.SetQuantity(inventory.Quantity + delta);
        storeInventoryRepository.Update(inventory);
        return inventory.Quantity;
    }
}
