namespace SmartShop.Contracts.Events;

/// <summary>
/// Tên topic Kafka của các integration event. Producer (Core) và consumer (các service khác) cùng dùng hằng số
/// này để không lệch tên — sai 1 ký tự thì consumer subscribe topic không bao giờ có message.
/// </summary>
public static class EventTopics
{
    // QUY ƯỚC SERIALIZE: producer luôn dùng JsonSerializer.Serialize() mặc định (PascalCase).
    // Consumer luôn dùng new JsonSerializerOptions(JsonSerializerDefaults.Web) để đọc.
    // Đổi một trong hai phía là vỡ contract giữa các service — có test giữ ở EventSerializationContractTests.

    public const string OrderPlaced = "smartshop.order.placed";
    public const string OrderCancelled = "smartshop.order.cancelled";
    public const string PaymentCompleted = "smartshop.payment.completed";
    public const string PaymentFailed = "smartshop.payment.failed";
    public const string StoreStockChanged = "smartshop.store.stock-changed";
    public const string OrderReadyForDelivery = "smartshop.order.ready-for-delivery";
    public const string ShipmentStatusChanged = "smartshop.shipment.status-changed";

    /// <summary>Topic chết cho message không xử lý được: giữ payload gốc để điều tra, không kẹt partition.</summary>
    public static string DeadLetter(string topic) => $"{topic}.dlq";
}
