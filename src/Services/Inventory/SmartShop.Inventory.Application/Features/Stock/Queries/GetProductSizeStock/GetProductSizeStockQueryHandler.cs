using MediatR;
using SmartShop.Inventory.Domain.Interfaces;

namespace SmartShop.Inventory.Application.Features.Stock.Queries.GetProductSizeStock;

public class GetProductSizeStockQueryHandler(IInventoryItemRepository itemRepository)
    : IRequestHandler<GetProductSizeStockQuery, IReadOnlyList<ProductSizeStockLine>>
{
    public async Task<IReadOnlyList<ProductSizeStockLine>> Handle(
        GetProductSizeStockQuery request, CancellationToken cancellationToken)
    {
        var items = await itemRepository.GetByStoreAndProductsAsync(
            request.StoreId, [request.ProductId], cancellationToken);

        return items
            .Where(i => i.SizeId.HasValue)
            .Select(i => new ProductSizeStockLine(i.SizeId!.Value, i.Sellable))
            .ToList();
    }
}
