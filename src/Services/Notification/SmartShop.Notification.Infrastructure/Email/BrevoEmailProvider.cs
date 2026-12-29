using System.Net.Http.Json;
using Microsoft.Extensions.Configuration;

namespace SmartShop.Notification.Infrastructure.Email;

internal sealed class BrevoEmailProvider(IConfiguration configuration, IHttpClientFactory httpClientFactory) : IEmailProvider
{
    public async Task SendAsync(EmailMessage message, CancellationToken ct = default)
    {
        var payload = new
        {
            sender = new { name = message.FromName, email = message.FromAddress },
            to = new[] { new { email = message.ToEmail, name = message.ToName } },
            subject = message.Subject,
            htmlContent = message.HtmlBody
        };

        using var request = new HttpRequestMessage(HttpMethod.Post, "https://api.brevo.com/v3/smtp/email")
        {
            Content = JsonContent.Create(payload)
        };
        request.Headers.Add("api-key", configuration["Email:ApiKey"]);

        using var client = httpClientFactory.CreateClient("Email");
        using var response = await client.SendAsync(request, ct);
        await EmailProviderHelper.EnsureSuccessAsync(response, "Brevo", ct);
    }
}
