namespace SmartShop.Contracts.Events;

/// <summary>
/// Core báo tồn kho của cửa hàng vừa đổi bởi thao tác chỉ Core thực hiện (nhập/hủy phiếu nhập, chỉnh tồn, hoàn hàng).
/// Mang giá trị tuyệt đối (không phải delta) để nhận trùng hoặc đảo thứ tự vẫn cho cùng kết quả.
/// </summary>
/// <param name="EventId">Khóa chống xử lý trùng ở phía nhận.</param>
public record StoreStockChangedIntegrationEvent(
    Guid EventId,
    DateTime OccurredAt,
    IReadOnlyList<StoreStockLine> Lines);

/// <param name="SizeId">null = dòng tồn cấp sản phẩm.</param>
/// <param name="Sku">Dùng khi Inventory chưa có dòng này và phải tạo mới.</param>
/// <param name="Quantity">Số lượng có thể bán (sellable) mong muốn sau thay đổi.</param>
public record StoreStockLine(Guid StoreId, Guid ProductId, Guid? SizeId, string Sku, int Quantity);
