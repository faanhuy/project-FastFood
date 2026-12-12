namespace SmartShop.Domain.Enums;

public enum ReturnReason
{
    Defective = 1,
    NotAsDescribed = 2,
    WrongSize = 3,
    ChangedMind = 4,
    // Hệ thống tự mở khi giao hàng thất bại và hàng đã về cửa hàng; khách không chọn lý do này.
    DeliveryFailed = 5
}
