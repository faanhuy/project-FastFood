using SmartShop.Domain.Common;

namespace SmartShop.Domain.Entities;

/// <summary>
/// Dấu vết integration event đã áp dụng, khóa theo EventId của producer. Kafka giao "ít nhất một lần" nên cùng một
/// ShipmentStatusChanged có thể đến nhiều lần; chặn trùng ở đây để không áp lại trạng thái lên đơn.
/// </summary>
public class InboxMessage : BaseEntity
{
    private InboxMessage() { }

    public DateTime ProcessedAt { get; private set; }

    public static InboxMessage Create(Guid eventId)
    {
        if (eventId == Guid.Empty)
            throw new ArgumentException("EventId is required.", nameof(eventId));

        return new InboxMessage
        {
            Id = eventId,
            ProcessedAt = DateTime.UtcNow
        };
    }
}
