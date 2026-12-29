using System.Net.Http.Headers;
using System.Net.Http.Json;
using System.Text.Json.Serialization;
using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.Logging;
using MimeKit;

namespace SmartShop.Notification.Infrastructure.Email;

internal sealed class GmailEmailProvider(
    IConfiguration configuration,
    IHttpClientFactory httpClientFactory,
    ILogger<GmailEmailProvider> logger) : IEmailProvider
{
    private static readonly SemaphoreSlim TokenLock = new(1, 1);
    private static string? s_accessToken;
    private static DateTime s_accessTokenExpiresAt = DateTime.MinValue;

    public async Task SendAsync(EmailMessage message, CancellationToken ct = default)
    {
        var mime = new MimeMessage();
        mime.From.Add(new MailboxAddress(message.FromName, message.FromAddress));
        mime.To.Add(new MailboxAddress(message.ToName, message.ToEmail));
        mime.Subject = message.Subject;
        mime.Body = new TextPart("html") { Text = message.HtmlBody };

        byte[] rawBytes;
        using (var stream = new MemoryStream())
        {
            await mime.WriteToAsync(stream, ct);
            rawBytes = stream.ToArray();
        }

        var payload = new { raw = Base64UrlEncode(rawBytes) };

        using var request = new HttpRequestMessage(
            HttpMethod.Post, "https://gmail.googleapis.com/gmail/v1/users/me/messages/send")
        {
            Content = JsonContent.Create(payload)
        };
        request.Headers.Authorization = new AuthenticationHeaderValue("Bearer", await GetAccessTokenAsync(ct));

        using var client = httpClientFactory.CreateClient("Email");
        using var response = await client.SendAsync(request, ct);
        await EmailProviderHelper.EnsureSuccessAsync(response, "Gmail", ct);
    }

    private async Task<string> GetAccessTokenAsync(CancellationToken ct)
    {
        if (!string.IsNullOrEmpty(s_accessToken) && DateTime.UtcNow < s_accessTokenExpiresAt.AddMinutes(-2))
            return s_accessToken;

        await TokenLock.WaitAsync(ct);
        try
        {
            if (!string.IsNullOrEmpty(s_accessToken) && DateTime.UtcNow < s_accessTokenExpiresAt.AddMinutes(-2))
                return s_accessToken;

            var tokenRequest = new FormUrlEncodedContent(new Dictionary<string, string>
            {
                ["client_id"] = configuration["Email:GmailClientId"] ?? string.Empty,
                ["client_secret"] = configuration["Email:GmailClientSecret"] ?? string.Empty,
                ["refresh_token"] = configuration["Email:GmailRefreshToken"] ?? string.Empty,
                ["grant_type"] = "refresh_token"
            });

            using var request = new HttpRequestMessage(HttpMethod.Post, "https://oauth2.googleapis.com/token")
            {
                Content = tokenRequest
            };
            using var client = httpClientFactory.CreateClient("Email");
            using var response = await client.SendAsync(request, ct);

            var token = await response.Content.ReadFromJsonAsync<GmailTokenResponse>(cancellationToken: ct);
            if (response.IsSuccessStatusCode && token is not null && !string.IsNullOrEmpty(token.AccessToken))
            {
                s_accessToken = token.AccessToken;
                s_accessTokenExpiresAt = DateTime.UtcNow.AddSeconds(token.ExpiresIn);
                return token.AccessToken;
            }

            var tokenError = await response.Content.ReadAsStringAsync(ct);
            logger.LogError("Gmail OAuth token failed ({StatusCode}): {Body}", (int)response.StatusCode, tokenError);
            throw new HttpRequestException($"Gmail OAuth token refresh failed: {(int)response.StatusCode}");
        }
        finally
        {
            TokenLock.Release();
        }
    }

    private static string Base64UrlEncode(byte[] bytes)
    {
        var base64 = Convert.ToBase64String(bytes);
        return base64.Replace('+', '-').Replace('/', '_').TrimEnd('=');
    }

    private sealed record GmailTokenResponse(
        [property: JsonPropertyName("access_token")] string AccessToken,
        [property: JsonPropertyName("expires_in")] int ExpiresIn);
}
