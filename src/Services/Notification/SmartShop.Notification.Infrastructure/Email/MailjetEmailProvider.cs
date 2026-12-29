using System.Net.Http.Headers;
using System.Net.Http.Json;
using System.Text;
using Microsoft.Extensions.Configuration;

namespace SmartShop.Notification.Infrastructure.Email;

internal sealed class MailjetEmailProvider(IConfiguration configuration, IHttpClientFactory httpClientFactory) : IEmailProvider
{
    public async Task SendAsync(EmailMessage message, CancellationToken ct = default)
    {
        var payload = new
        {
            Messages = new[]
            {
                new
                {
                    From = new { Email = message.FromAddress, Name = message.FromName },
                    To = new[] { new { Email = message.ToEmail, Name = message.ToName } },
                    Subject = message.Subject,
                    HTMLPart = message.HtmlBody
                }
            }
        };

        using var request = new HttpRequestMessage(HttpMethod.Post, "https://api.mailjet.com/v3.1/send")
        {
            Content = JsonContent.Create(payload)
        };
        var credentials = $"{configuration["Email:ApiKey"]}:{configuration["Email:SecretKey"]}";
        request.Headers.Authorization = new AuthenticationHeaderValue(
            "Basic", Convert.ToBase64String(Encoding.UTF8.GetBytes(credentials)));

        using var client = httpClientFactory.CreateClient("Email");
        using var response = await client.SendAsync(request, ct);
        await EmailProviderHelper.EnsureSuccessAsync(response, "Mailjet", ct);
    }
}
