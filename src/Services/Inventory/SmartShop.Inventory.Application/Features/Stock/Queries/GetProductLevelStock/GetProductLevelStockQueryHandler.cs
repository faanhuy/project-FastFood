using MediatR;
using SmartShop.Inventory.Domain.Interfaces;

namespace SmartShop.Inventory.Application.Features.Stock.Queries.GetProductLevelStock;

public class GetProductLevelStockQueryHandler(IInventoryItemRepository itemRepository)
    : IRequestHandler<GetProductLevelStockQuery, IReadOnlyDictionary<Guid, int>>
{
    public async Task<IReadOnlyDictionary<Guid, int>> Handle(
        GetProductLevelStockQuery request, CancellationToken cancellationToken)
    {
        var productIds = request.ProductIds.Distinct().ToList();
        var items = await itemRepository.GetByStoreAndProductsAsync(request.StoreId, productIds, cancellationToken);
        var byProduct = items.ToLookup(i => i.ProductId);

        var result = new Dictionary<Guid, int>(productIds.Count);
        foreach (var productId in productIds)
        {
            var rows = byProduct[productId].ToList();
            var sizeRows = rows.Where(r => r.SizeId.HasValue).ToList();

            // Sản phẩm có size: tồn bán được của sản phẩm là tổng các size (dòng không size, nếu có, chỉ là dòng
            // tổng hợp phía Core nên không cộng thêm để khỏi đếm đôi). Không có size: lấy dòng không size.
            result[productId] = sizeRows.Count > 0
                ? sizeRows.Sum(r => r.Sellable)
                : rows.FirstOrDefault(r => r.SizeId is null)?.Sellable ?? 0;
        }

        return result;
    }
}
