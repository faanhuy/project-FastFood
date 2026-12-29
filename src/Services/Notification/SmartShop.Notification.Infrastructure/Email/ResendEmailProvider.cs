using System.Net.Http.Headers;
using System.Net.Http.Json;
using Microsoft.Extensions.Configuration;

namespace SmartShop.Notification.Infrastructure.Email;

internal sealed class ResendEmailProvider(IConfiguration configuration, IHttpClientFactory httpClientFactory) : IEmailProvider
{
    public async Task SendAsync(EmailMessage message, CancellationToken ct = default)
    {
        var payload = new
        {
            from = $"{message.FromName} <{message.FromAddress}>",
            to = new[] { message.ToEmail },
            subject = message.Subject,
            html = message.HtmlBody
        };

        using var request = new HttpRequestMessage(HttpMethod.Post, "https://api.resend.com/emails")
        {
            Content = JsonContent.Create(payload)
        };
        request.Headers.Authorization = new AuthenticationHeaderValue("Bearer", configuration["Email:ApiKey"]);

        using var client = httpClientFactory.CreateClient("Email");
        using var response = await client.SendAsync(request, ct);
        await EmailProviderHelper.EnsureSuccessAsync(response, "Resend", ct);
    }
}
