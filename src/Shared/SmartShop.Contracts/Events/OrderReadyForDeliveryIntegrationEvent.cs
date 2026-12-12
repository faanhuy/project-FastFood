namespace SmartShop.Contracts.Events;

/// <summary>
/// Core → Delivery: phát khi đơn đã sẵn sàng giao.
/// COD phát ngay sau khi PlaceOrder lưu thành công; VNPay phát trong transaction callback thanh toán (khi Paid).
/// Producer dùng <c>JsonSerializer.Serialize()</c> mặc định (PascalCase), consumer đọc bằng
/// <c>JsonSerializerDefaults.Web</c> — xem quy ước ở <see cref="EventTopics"/>.
/// </summary>
public record OrderReadyForDeliveryIntegrationEvent(
    Guid EventId,
    Guid OrderId,
    Guid UserId,
    Guid StoreId,
    string OrderCode,
    decimal CodAmount,                 // 0 nếu prepaid
    string RecipientName,
    string RecipientPhone,
    string AddressLine,                // street
    string? WardName,
    string? ProvinceName,
    int ItemCount,
    decimal TotalAmount,
    DateTime OccurredAt);
