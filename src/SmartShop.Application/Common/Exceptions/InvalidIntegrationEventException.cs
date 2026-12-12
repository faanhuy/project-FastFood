namespace SmartShop.Application.Common.Exceptions;

/// <summary>
/// Message không thể xử lý vì chính nội dung của nó (JSON hỏng, thiếu EventId/OrderId, trạng thái shipment lạ).
/// Thử lại bao nhiêu lần cũng vẫn hỏng nên consumer bỏ qua message thay vì retry mãi làm kẹt partition.
/// </summary>
public class InvalidIntegrationEventException : Exception
{
    public InvalidIntegrationEventException(string message) : base(message) { }

    public InvalidIntegrationEventException(string message, Exception innerException)
        : base(message, innerException) { }
}
