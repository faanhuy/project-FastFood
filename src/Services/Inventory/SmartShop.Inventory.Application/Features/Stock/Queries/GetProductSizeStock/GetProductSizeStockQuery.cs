using MediatR;

namespace SmartShop.Inventory.Application.Features.Stock.Queries.GetProductSizeStock;

public record ProductSizeStockLine(Guid SizeId, int Sellable);

public record GetProductSizeStockQuery(Guid StoreId, Guid ProductId) : IRequest<IReadOnlyList<ProductSizeStockLine>>;
