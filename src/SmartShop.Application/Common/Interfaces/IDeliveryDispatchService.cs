namespace SmartShop.Application.Common.Interfaces;

/// <summary>
/// Gọi trực tiếp Delivery Service qua HTTP (fallback khi Kafka tắt).
/// Dùng để tạo vận đơn khi đơn đã sẵn sàng giao. Side effect: swallow lỗi, log, không làm fail luồng chính.
/// </summary>
public interface IDeliveryDispatchService
{
    Task DispatchOrderAsync(DeliveryDispatchRequest request, CancellationToken ct = default);
}
