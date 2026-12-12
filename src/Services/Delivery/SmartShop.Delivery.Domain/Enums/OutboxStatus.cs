namespace SmartShop.Delivery.Domain.Enums;

// Cùng shape với Core: giá trị tường minh để DB đọc được khi có bản ghi cũ.
public enum OutboxStatus
{
    Pending = 0,
    Published = 1,
    Failed = 2
}
