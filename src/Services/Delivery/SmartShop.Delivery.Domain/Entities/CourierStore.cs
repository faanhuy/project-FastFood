namespace SmartShop.Delivery.Domain.Entities;

/// <summary>
/// Bảng nối tài xế ↔ chi nhánh: một tài xế có thể giao hàng cho nhiều chi nhánh.
/// Khóa chính ghép (CourierId, StoreId) chặn gán trùng.
/// </summary>
public class CourierStore
{
    public Guid CourierId { get; private set; }
    public Guid StoreId { get; private set; }

    private CourierStore() { }

    public CourierStore(Guid courierId, Guid storeId)
    {
        if (courierId == Guid.Empty)
            throw new ArgumentException("CourierId is required.", nameof(courierId));
        if (storeId == Guid.Empty)
            throw new ArgumentException("StoreId is required.", nameof(storeId));

        CourierId = courierId;
        StoreId = storeId;
    }
}
