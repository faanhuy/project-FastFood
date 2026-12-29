using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.Logging;
using SmartShop.Notification.Application.Common.Interfaces;

namespace SmartShop.Notification.Infrastructure.Email;

/// <summary>
/// Email service cho Notification service.
/// Hỗ trợ SMTP + HTTP providers (Gmail/Brevo/Resend/Mailjet).
/// </summary>
public sealed class EmailService(
    IConfiguration configuration,
    ILogger<EmailService> logger,
    ILoggerFactory loggerFactory,
    IHttpClientFactory httpClientFactory) : IEmailService
{
    public Task SendOrderCancelledAsync(string toEmail, string toName, Guid orderId)
    {
        var (subject, body) = EmailTemplateBuilder.OrderCancelled(toName, orderId);
        return SendAsync(toEmail, toName, subject, body);
    }

    public Task SendOrderPlacedAsync(
        string toEmail,
        string toName,
        Guid orderId,
        string orderNumber,
        List<NotificationOrderItemInfo> items,
        decimal totalAmount)
    {
        var (subject, body) = EmailTemplateBuilder.OrderPlaced(toName, orderNumber, items, totalAmount);
        return SendAsync(toEmail, toName, subject, body);
    }

    public Task SendPaymentCompletedAsync(string toEmail, string toName, Guid orderId, decimal amount, string method)
    {
        var (subject, body) = EmailTemplateBuilder.PaymentCompleted(toName, orderId, amount, method);
        return SendAsync(toEmail, toName, subject, body);
    }

    public Task SendPaymentFailedAsync(string toEmail, string toName, Guid orderId, string? reason)
    {
        var (subject, body) = EmailTemplateBuilder.PaymentFailed(toName, orderId, reason);
        return SendAsync(toEmail, toName, subject, body);
    }

    private async Task SendAsync(string toEmail, string toName, string subject, string htmlBody)
    {
        if (!IsConfigured())
        {
            logger.LogInformation("Email skipped (disabled or provider not configured): {Subject}", subject);
            return;
        }

        var fromName = configuration["Email:FromName"] ?? "SmartShop";
        var fromAddress = configuration["Email:FromAddress"]
            ?? configuration["Email:Username"]
            ?? string.Empty;

        var provider = CreateProvider();
        await provider.SendAsync(new EmailMessage(toEmail, toName, subject, htmlBody, fromName, fromAddress));

        logger.LogInformation("Email đã gửi tới {ToEmail}: {Subject}", toEmail, subject);
    }

    private IEmailProvider CreateProvider()
    {
        var provider = configuration.GetValue<string>("Email:Provider") ?? "SMTP";
        if (provider.Equals("Brevo", StringComparison.OrdinalIgnoreCase))
            return new BrevoEmailProvider(configuration, httpClientFactory);
        if (provider.Equals("Resend", StringComparison.OrdinalIgnoreCase))
            return new ResendEmailProvider(configuration, httpClientFactory);
        if (provider.Equals("Mailjet", StringComparison.OrdinalIgnoreCase))
            return new MailjetEmailProvider(configuration, httpClientFactory);
        if (provider.Equals("Gmail", StringComparison.OrdinalIgnoreCase))
            return new GmailEmailProvider(configuration, httpClientFactory, loggerFactory.CreateLogger<GmailEmailProvider>());
        return new SmtpEmailProvider(configuration);
    }

    private bool IsConfigured()
    {
        if (!configuration.GetValue("Email:Enabled", false)) return false;

        var provider = configuration.GetValue<string>("Email:Provider") ?? "SMTP";
        if (provider.Equals("Gmail", StringComparison.OrdinalIgnoreCase))
        {
            return !string.IsNullOrWhiteSpace(configuration["Email:GmailClientId"])
                && !string.IsNullOrWhiteSpace(configuration["Email:GmailClientSecret"])
                && !string.IsNullOrWhiteSpace(configuration["Email:GmailRefreshToken"])
                && !string.IsNullOrWhiteSpace(configuration["Email:FromAddress"]);
        }

        if (IsHttpProvider(provider))
        {
            if (string.IsNullOrWhiteSpace(configuration["Email:ApiKey"]) ||
                string.IsNullOrWhiteSpace(configuration["Email:FromAddress"])) return false;

            return !provider.Equals("Mailjet", StringComparison.OrdinalIgnoreCase)
                || !string.IsNullOrWhiteSpace(configuration["Email:SecretKey"]);
        }

        return !string.IsNullOrWhiteSpace(configuration["Email:SmtpHost"]);
    }

    private static bool IsHttpProvider(string provider) =>
        provider.Equals("Brevo", StringComparison.OrdinalIgnoreCase) ||
        provider.Equals("Resend", StringComparison.OrdinalIgnoreCase) ||
        provider.Equals("Mailjet", StringComparison.OrdinalIgnoreCase);
}
