using SmartShop.Domain.Common;

namespace SmartShop.Domain.Entities;

public class SupportMessage : BaseAuditableEntity
{
    public Guid ConversationId { get; private set; }
    public string SenderType { get; private set; } = string.Empty;
    public Guid? SenderId { get; private set; }
    public string? SenderName { get; private set; }
    public string Content { get; private set; } = string.Empty;
    public bool IsRead { get; private set; }

    private SupportMessage() { }

    public static SupportMessage Create(
        Guid conversationId,
        string senderType,
        Guid? senderId,
        string? senderName,
        string content)
    {
        ArgumentException.ThrowIfNullOrWhiteSpace(senderType);
        ArgumentException.ThrowIfNullOrWhiteSpace(content);

        return new SupportMessage
        {
            ConversationId = conversationId,
            SenderType = senderType,
            SenderId = senderId,
            SenderName = string.IsNullOrWhiteSpace(senderName) ? null : senderName.Trim(),
            Content = content.Trim()
        };
    }

    public void MarkAsRead() => IsRead = true;
}
