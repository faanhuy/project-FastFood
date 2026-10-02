using MediatR;

namespace SmartShop.Inventory.Application.Features.Stock.Commands.SetStockLevels;

/// <param name="Quantity">Sellable mong muốn (giá trị tuyệt đối, không phải delta).</param>
public record SetStockLevelLine(Guid StoreId, Guid ProductId, Guid? SizeId, string Sku, int Quantity);

/// <param name="EventId">Id event của producer — dùng để bỏ qua event đã áp dụng.</param>
public record SetStockLevelsCommand(Guid EventId, IReadOnlyList<SetStockLevelLine> Lines) : IRequest;
