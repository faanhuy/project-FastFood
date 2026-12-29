namespace SmartShop.Notification.Infrastructure.Email;

internal interface IEmailProvider
{
    Task SendAsync(EmailMessage message, CancellationToken ct = default);
}

internal sealed record EmailMessage(
    string ToEmail,
    string ToName,
    string Subject,
    string HtmlBody,
    string FromName,
    string FromAddress);
