using SmartShop.Delivery.Domain.Entities;

namespace SmartShop.Delivery.Application.Features.Notifications;

/// <summary>Một thông báo hiển thị trong app tài xế; text do app dịch từ TitleKey/MessageKey.</summary>
public record DriverNotificationDto(
    Guid Id,
    string TitleKey,
    string MessageKey,
    string? ParamsJson,
    bool IsRead,
    DateTime? ReadAt,
    Guid? ShipmentId,
    Guid? OrderId,
    DateTime CreatedAt)
{
    public static DriverNotificationDto FromEntity(DriverNotification n) => new(
        n.Id, n.TitleKey, n.MessageKey, n.ParamsJson, n.IsRead, n.ReadAt,
        n.ShipmentId, n.OrderId, n.CreatedAt);
}

public record DriverNotificationListDto(List<DriverNotificationDto> Items, int UnreadCount);
