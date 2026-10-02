namespace SmartShop.Application.Common.Interfaces;

/// <summary>
/// Ghi vào Outbox một event báo tồn kho cửa hàng vừa đổi để Inventory Service cập nhật theo.
/// Chỉ thêm outbox message vào unit of work hiện tại: caller phải gọi <c>SaveChangesAsync</c> sau đó
/// để event được lưu nguyên tử cùng thay đổi tồn kho.
/// </summary>
public interface IStoreStockSyncEmitter
{
    Task EmitAsync(IReadOnlyCollection<StoreStockSyncLine> lines, CancellationToken ct = default);
}

/// <param name="SizeId">ProductSize.Id; null = dòng tồn cấp sản phẩm.</param>
/// <param name="Quantity">Số lượng tuyệt đối của Core sau khi thay đổi.</param>
public record StoreStockSyncLine(Guid StoreId, Guid ProductId, Guid? SizeId, int Quantity);
