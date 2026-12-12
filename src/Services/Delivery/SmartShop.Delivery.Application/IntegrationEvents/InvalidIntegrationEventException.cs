namespace SmartShop.Delivery.Application.IntegrationEvents;

/// <summary>
/// Message không thể xử lý vì chính nội dung của nó (JSON hỏng, thiếu field bắt buộc, topic lạ). Thử lại bao
/// nhiêu lần cũng vẫn hỏng nên consumer bỏ qua message thay vì retry mãi làm kẹt partition.
/// </summary>
public class InvalidIntegrationEventException : Exception
{
    public InvalidIntegrationEventException(string message)
        : base(message) { }

    public InvalidIntegrationEventException(string message, Exception inner)
        : base(message, inner) { }
}
