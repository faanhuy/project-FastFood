namespace SmartShop.Application.Common.Interfaces;

/// <summary>
/// Gửi thông báo đơn hàng trực tiếp lên Notification Service qua HTTP (fallback khi Kafka tắt).
/// Gọi là side effect: swallow lỗi, log, không làm thất bại luồng nghiệp vụ chính (đặt/hủy đơn).
/// </summary>
public interface IOrderNotifyService
{
    /// <summary>
    /// Ghi nhận thông báo đơn hàng (đặt hàng, hủy đơn, đổi trạng thái...) lên Notification Service.
    /// </summary>
    /// <param name="userId">ID khách hàng nhận thông báo.</param>
    /// <param name="eventType">Tên sự kiện (vd OrderPlacedIntegrationEvent, OrderCancelledIntegrationEvent).</param>
    /// <param name="titleKey">Khóa dịch tiêu đề i18n.</param>
    /// <param name="messageKey">Khóa dịch nội dung i18n.</param>
    /// <param name="paramsJson">Tham số chuyển cho i18n (JSON).</param>
    /// <param name="orderId">ID đơn hàng liên quan (nếu có).</param>
    /// <param name="userEmail">Email khách hàng.</param>
    /// <param name="userName">Tên khách hàng.</param>
    /// <param name="amount">Số tiền liên quan (nếu có).</param>
    /// <param name="paymentMethod">Phương thức thanh toán (nếu có).</param>
    /// <param name="reason">Lý do (nếu có).</param>
    /// <param name="orderNumber">Mã đơn hàng ngắn (nếu có).</param>
    /// <param name="items">Danh sách sản phẩm trong đơn (nếu có).</param>
    /// <param name="ct">Cancellation token.</param>
    Task NotifyAsync(
        Guid userId,
        string eventType,
        string titleKey,
        string messageKey,
        string? paramsJson,
        Guid? orderId = null,
        string? userEmail = null,
        string? userName = null,
        decimal? amount = null,
        string? paymentMethod = null,
        string? reason = null,
        string? orderNumber = null,
        IReadOnlyList<OrderNotifyItem>? items = null,
        CancellationToken ct = default);
}

public record OrderNotifyItem(string ProductName, int Quantity, decimal UnitPrice);
