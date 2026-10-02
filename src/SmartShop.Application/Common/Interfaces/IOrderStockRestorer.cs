using SmartShop.Domain.Entities;

namespace SmartShop.Application.Common.Interfaces;

/// <summary>
/// Hoàn lại tồn kho Core (StoreInventory + StoreSizeInventory) cho toàn bộ item của một đơn.
/// Dùng chung cho hủy đơn phía user (CancelOrder) và hủy đơn phía admin (UpdateOrderStatus),
/// tránh nhân bản logic trải phẳng product/combo/size. Không tự gọi SaveChanges — caller gộp
/// chung vào UnitOfWork của mình để nằm trong cùng một transaction.
/// </summary>
public interface IOrderStockRestorer
{
    Task RestoreCoreStockAsync(Order order, CancellationToken ct = default);
}
