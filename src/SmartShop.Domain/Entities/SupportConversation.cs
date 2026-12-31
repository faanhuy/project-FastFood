using SmartShop.Domain.Common;

namespace SmartShop.Domain.Entities;

public class SupportConversation : BaseAuditableEntity
{
    private readonly List<SupportMessage> _messages = [];

    public Guid? CustomerId { get; private set; }
    public string? GuestToken { get; private set; }
    public string CustomerName { get; private set; } = "Guest";
    public string Status { get; private set; } = "Open";
    public Guid? AssignedStaffId { get; private set; }
    public string? AssignedStaffName { get; private set; }
    public string? LastMessagePreview { get; private set; }
    public DateTime? LastMessageAt { get; private set; }
    public int UnreadForCustomer { get; private set; }
    public int UnreadForStaff { get; private set; }

    public IReadOnlyList<SupportMessage> Messages => _messages.AsReadOnly();

    private SupportConversation() { }

    public static SupportConversation Create(
        Guid? customerId,
        string? guestToken,
        string? customerName)
    {
        return new SupportConversation
        {
            CustomerId = customerId,
            GuestToken = string.IsNullOrWhiteSpace(guestToken) ? null : guestToken.Trim(),
            CustomerName = string.IsNullOrWhiteSpace(customerName) ? "Guest" : customerName.Trim(),
            Status = "Open"
        };
    }

    public SupportMessage AddMessage(
        string senderType,
        Guid? senderId,
        string? senderName,
        string content)
    {
        ArgumentException.ThrowIfNullOrWhiteSpace(senderType);
        ArgumentException.ThrowIfNullOrWhiteSpace(content);

        var message = SupportMessage.Create(
            Id,
            senderType,
            senderId,
            senderName,
            content.Trim());

        _messages.Add(message);
        LastMessagePreview = message.Content.Length > 500
            ? message.Content[..500]
            : message.Content;
        LastMessageAt = DateTime.UtcNow;

        if (senderType == "Customer")
        {
            UnreadForStaff++;
            UnreadForCustomer = 0;
            if (Status == "Closed")
                Status = "Open";
        }
        else if (senderType == "Staff")
        {
            UnreadForCustomer++;
            UnreadForStaff = 0;
        }

        return message;
    }

    public void AssignStaff(Guid staffId, string? staffName)
    {
        AssignedStaffId = staffId;
        AssignedStaffName = staffName;
        Status = "Assigned";
    }

    public void Close()
    {
        Status = "Closed";
        UnreadForCustomer = 0;
        UnreadForStaff = 0;
    }

    public void MarkRead(bool byCustomer)
    {
        if (byCustomer) UnreadForCustomer = 0;
        else UnreadForStaff = 0;
    }
}
