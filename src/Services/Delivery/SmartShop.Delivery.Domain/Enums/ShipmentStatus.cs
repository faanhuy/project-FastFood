namespace SmartShop.Delivery.Domain.Enums;

// Giá trị tường minh bắt đầu từ 1: default 0 của enum không được lặng lẽ trùng một trạng thái hợp lệ.
public enum ShipmentStatus
{
    Pending = 1,
    Assigned = 2,
    PickedUp = 3,
    OutForDelivery = 4,
    Delivered = 5,
    Failed = 6,
    ReturnedToStore = 7,
    Cancelled = 8
}
