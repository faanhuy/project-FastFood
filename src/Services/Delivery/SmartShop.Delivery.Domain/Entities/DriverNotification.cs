using SmartShop.Delivery.Domain.Common;

namespace SmartShop.Delivery.Domain.Entities;

/// <summary>
/// Thông báo trong app tài xế (chuông). Lưu theo UserId của tài khoản tài xế thay vì CourierId:
/// JWT/đăng nhập gắn với user, còn hồ sơ courier có thể đổi mà user giữ nguyên.
/// TitleKey/MessageKey là key i18n, app tài xế tự dịch theo locale.
/// </summary>
public class DriverNotification : BaseAuditableEntity
{
    private DriverNotification() { }

    public Guid UserId { get; private set; }
    public Guid? ShipmentId { get; private set; }
    public Guid? OrderId { get; private set; }
    public string TitleKey { get; private set; } = string.Empty;
    public string MessageKey { get; private set; } = string.Empty;

    /// <summary>JSON tham số nội suy cho message key (mã đơn, người nhận, địa chỉ...).</summary>
    public string? ParamsJson { get; private set; }

    public bool IsRead { get; private set; }
    public DateTime? ReadAt { get; private set; }

    public static DriverNotification Create(
        Guid userId,
        string titleKey,
        string messageKey,
        string? paramsJson = null,
        Guid? shipmentId = null,
        Guid? orderId = null)
    {
        if (userId == Guid.Empty)
            throw new ArgumentException("UserId is required.", nameof(userId));
        ArgumentException.ThrowIfNullOrWhiteSpace(titleKey);
        ArgumentException.ThrowIfNullOrWhiteSpace(messageKey);

        return new DriverNotification
        {
            UserId = userId,
            TitleKey = titleKey,
            MessageKey = messageKey,
            ParamsJson = paramsJson,
            ShipmentId = shipmentId,
            OrderId = orderId
        };
    }

    public void MarkAsRead()
    {
        if (IsRead) return;

        IsRead = true;
        // UTC: Npgsql timestamptz bắt buộc Kind=Utc.
        ReadAt = DateTime.UtcNow;
    }
}
