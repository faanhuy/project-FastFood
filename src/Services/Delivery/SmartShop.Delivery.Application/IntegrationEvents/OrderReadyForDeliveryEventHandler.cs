using System.Globalization;
using System.Text.Json;
using SmartShop.Contracts.Events;
using SmartShop.Delivery.Application.Common.Interfaces;
using SmartShop.Delivery.Domain.Entities;
using SmartShop.Delivery.Domain.Interfaces;

namespace SmartShop.Delivery.Application.IntegrationEvents;

/// <summary>
/// Tạo shipment khi Core báo đơn đã sẵn sàng giao. Không biết gì về Kafka: consumer đưa vào (topic, payload),
/// class này tự deserialize và ghi shipment + inbox trong cùng một transaction.
///
/// Kafka giao "ít nhất một lần": inbox theo EventId chặn xử lý trùng, còn unique index OrderId ở DB chặn
/// trường hợp event mới nhưng đơn đã có shipment.
/// </summary>
public class OrderReadyForDeliveryEventHandler(
    IShipmentRepository shipmentRepository,
    IInboxMessageRepository inboxRepository,
    IUnitOfWork unitOfWork)
{
    /// <summary>Các topic handler này hiểu được — consumer subscribe đúng danh sách này.</summary>
    public static IReadOnlyList<string> Topics { get; } = [EventTopics.OrderReadyForDelivery];

    // Core serialize event bằng System.Text.Json mặc định (PascalCase); Web defaults đọc không phân biệt hoa/thường.
    private static readonly JsonSerializerOptions JsonOptions = new(JsonSerializerDefaults.Web);

    /// <exception cref="InvalidIntegrationEventException">Message hỏng — không nên retry.</exception>
    public async Task HandleAsync(string topic, string payload, CancellationToken ct)
    {
        if (topic != EventTopics.OrderReadyForDelivery)
            throw new InvalidIntegrationEventException($"Unexpected topic '{topic}'.");

        var evt = Deserialize<OrderReadyForDeliveryIntegrationEvent>(payload);
        Validate(evt);

        // Đã xử lý event này rồi (message giao lại) → không làm gì nữa.
        if (await inboxRepository.ExistsAsync(evt.EventId, ct))
            return;

        if (await shipmentRepository.GetByOrderIdAsync(evt.OrderId, ct) is null)
        {
            var shipment = Shipment.Create(
                evt.OrderId,
                evt.StoreId,
                BuildShipmentCode(evt.OrderId),
                evt.RecipientName,
                evt.RecipientPhone,
                evt.AddressLine,
                evt.WardName,
                evt.ProvinceName,
                evt.CodAmount,
                evt.UserId);

            await shipmentRepository.AddAsync(shipment, ct);
        }

        // Luôn ghi inbox (kể cả khi shipment đã tồn tại) để event này không bị xử lý lại lần nữa.
        // Một SaveChanges duy nhất: shipment + inbox cùng thành công hoặc cùng rollback.
        await inboxRepository.AddAsync(InboxMessage.Create(evt.EventId), ct);
        await unitOfWork.SaveChangesAsync(ct);
    }

    private static void Validate(OrderReadyForDeliveryIntegrationEvent evt)
    {
        if (evt.EventId == Guid.Empty)
            throw new InvalidIntegrationEventException("Event has an empty EventId.");
        if (evt.OrderId == Guid.Empty)
            throw new InvalidIntegrationEventException("Event has an empty OrderId.");
        if (evt.StoreId == Guid.Empty)
            throw new InvalidIntegrationEventException("Event has an empty StoreId.");
        if (string.IsNullOrWhiteSpace(evt.RecipientName))
            throw new InvalidIntegrationEventException("Event is missing RecipientName.");
        if (string.IsNullOrWhiteSpace(evt.RecipientPhone))
            throw new InvalidIntegrationEventException("Event is missing RecipientPhone.");
        if (string.IsNullOrWhiteSpace(evt.AddressLine))
            throw new InvalidIntegrationEventException("Event is missing AddressLine.");
        if (evt.CodAmount < 0)
            throw new InvalidIntegrationEventException("Event has a negative CodAmount.");
        if (evt.ItemCount < 0)
            throw new InvalidIntegrationEventException("Event has a negative ItemCount.");
    }

    /// <summary>
    /// Plan chỉ ví dụ dạng <c>SHP-20261214-0001</c> (cần sequence → dễ race giữa nhiều instance).
    /// Dùng 6 ký tự đầu của OrderId làm hậu tố: orderId duy nhất nên code duy nhất, không cần sequence,
    /// không race. Nếu OrderId trùng thì shipment đã tồn tại (unique index) nên nhánh tạo mới không chạy.
    /// </summary>
    private static string BuildShipmentCode(Guid orderId)
    {
        var date = DateTime.UtcNow.ToString("yyyyMMdd", CultureInfo.InvariantCulture);
        var suffix = orderId.ToString("N")[..6].ToUpperInvariant();
        return $"SHP-{date}-{suffix}";
    }

    private static T Deserialize<T>(string payload) where T : class
    {
        try
        {
            return JsonSerializer.Deserialize<T>(payload, JsonOptions)
                ?? throw new InvalidIntegrationEventException($"Payload for {typeof(T).Name} is null.");
        }
        catch (JsonException ex)
        {
            throw new InvalidIntegrationEventException($"Payload for {typeof(T).Name} is not valid JSON.", ex);
        }
    }
}
