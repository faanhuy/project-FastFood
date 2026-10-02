using SmartShop.Inventory.Domain.Common;

namespace SmartShop.Inventory.Domain.Entities;

/// <summary>
/// Dấu vết event đã áp dụng, khóa theo EventId của producer. Kafka giao "ít nhất một lần" và event đồng bộ tồn là
/// giá trị tuyệt đối: áp lại event cũ sau khi có reservation chen giữa sẽ ghi đè sai, nên phải chặn xử lý trùng.
/// </summary>
public class ProcessedIntegrationEvent : BaseEntity
{
    private ProcessedIntegrationEvent() { }

    public DateTime ProcessedAt { get; private set; }

    public static ProcessedIntegrationEvent Create(Guid eventId)
    {
        if (eventId == Guid.Empty)
            throw new ArgumentException("EventId is required.", nameof(eventId));

        return new ProcessedIntegrationEvent
        {
            Id = eventId,
            ProcessedAt = DateTime.UtcNow      // UTC: Npgsql timestamptz bắt buộc Kind=Utc
        };
    }
}
