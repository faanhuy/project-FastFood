using MediatR;

namespace SmartShop.Inventory.Application.Features.Stock.Queries.GetProductLevelStock;

// Trả sellable theo từng product; product không có dòng tồn nào được trả 0 (không ném NotFound).
public record GetProductLevelStockQuery(Guid StoreId, IReadOnlyList<Guid> ProductIds)
    : IRequest<IReadOnlyDictionary<Guid, int>>;
