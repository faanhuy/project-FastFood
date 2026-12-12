using SmartShop.Domain.Common;
using SmartShop.Domain.Enums;

namespace SmartShop.Domain.Entities;

/// <summary>
/// Góp ý/báo cáo của người dùng web hoặc tài xế. Phân biệt nguồn bằng <see cref="Source"/>
/// để admin quản lý tập trung nhưng nội dung phù hợp từng ứng dụng.
/// </summary>
public class Feedback : BaseAuditableEntity
{
    public Guid? UserId { get; private set; }
    public FeedbackSource Source { get; private set; }
    public FeedbackCategory Category { get; private set; }
    public string? Subject { get; private set; }
    public string Message { get; private set; } = string.Empty;
    public int? Rating { get; private set; }
    public string? ContactEmail { get; private set; }
    public string? ContactPhone { get; private set; }
    public Guid? OrderId { get; private set; }
    public Guid? ShipmentId { get; private set; }
    public string? PageUrl { get; private set; }
    public FeedbackStatus Status { get; private set; }
    public string? AdminNote { get; private set; }

    private Feedback() { }

    public static Feedback Create(
        Guid? userId,
        FeedbackSource source,
        FeedbackCategory category,
        string? subject,
        string message,
        int? rating,
        string? contactEmail,
        string? contactPhone,
        Guid? orderId,
        Guid? shipmentId,
        string? pageUrl)
    {
        ArgumentException.ThrowIfNullOrWhiteSpace(message);

        return new Feedback
        {
            UserId = userId,
            Source = source,
            Category = category,
            Subject = string.IsNullOrWhiteSpace(subject) ? null : subject.Trim(),
            Message = message.Trim(),
            Rating = rating,
            ContactEmail = string.IsNullOrWhiteSpace(contactEmail) ? null : contactEmail.Trim(),
            ContactPhone = string.IsNullOrWhiteSpace(contactPhone) ? null : contactPhone.Trim(),
            OrderId = orderId,
            ShipmentId = shipmentId,
            PageUrl = string.IsNullOrWhiteSpace(pageUrl) ? null : pageUrl.Trim(),
            Status = FeedbackStatus.New
        };
    }

    public void UpdateStatus(FeedbackStatus status, string? adminNote)
    {
        Status = status;
        AdminNote = string.IsNullOrWhiteSpace(adminNote) ? null : adminNote.Trim();
    }
}
