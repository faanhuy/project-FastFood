namespace SmartShop.Contracts.Events;

/// <summary>
/// Delivery → Core (+ Notification): phát mỗi lần shipment đổi trạng thái.
/// Kafka key = OrderId để mọi event của cùng đơn vào cùng partition (giữ thứ tự); consumer dedup theo EventId
/// và bỏ qua event có OccurredAt cũ hơn trạng thái hiện tại.
/// Producer dùng <c>JsonSerializer.Serialize()</c> mặc định (PascalCase), consumer đọc bằng
/// <c>JsonSerializerDefaults.Web</c> — xem quy ước ở <see cref="EventTopics"/>.
/// </summary>
public record ShipmentStatusChangedIntegrationEvent(
    Guid EventId,
    Guid ShipmentId,
    Guid OrderId,
    string ShipmentCode,
    string FromStatus,
    string ToStatus,
    int AttemptCount,
    decimal CodExpected,
    decimal CodCollected,
    string? FailureReason,
    string? ProofImageUrl,
    DateTime OccurredAt);
