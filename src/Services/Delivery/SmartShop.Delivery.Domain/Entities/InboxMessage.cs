using SmartShop.Delivery.Domain.Common;

namespace SmartShop.Delivery.Domain.Entities;

/// <summary>
/// Dấu vết event đã áp dụng, khóa theo EventId của producer. Kafka giao "ít nhất một lần" nên cùng một
/// OrderReadyForDelivery có thể đến nhiều lần; chặn trùng ở đây để không tạo shipment lặp.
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
            ProcessedAt = DateTime.UtcNow      // UTC: Npgsql timestamptz bắt buộc Kind=Utc
        };
    }
}
