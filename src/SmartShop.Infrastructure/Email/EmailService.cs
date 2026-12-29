using System.Net;
using System.Net.Http.Headers;
using System.Net.Http.Json;
using System.Text;
using System.Text.Json.Serialization;
using MailKit.Net.Smtp;
using MailKit.Security;
using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.Logging;
using MimeKit;
using SmartShop.Application.Common.Interfaces;

namespace SmartShop.Infrastructure.Email;

// Hỗ trợ 5 transport qua cấu hình Email:Provider (SMTP | Brevo | Resend | Mailjet | Gmail).
// Render Free chặn outbound SMTP 25/465/587 → cloud dùng HTTP API qua HTTPS 443.
public class EmailService(
    IConfiguration configuration,
    ILogger<EmailService> logger,
    IHttpClientFactory httpClientFactory) : IEmailService
{
    // EmailService được đăng ký Scoped; cache token ở cấp process để tránh gọi OAuth mỗi lần gửi.
    private static readonly SemaphoreSlim s_gmailTokenLock = new(1, 1);
    private static string? s_gmailAccessToken;
    private static DateTime s_gmailAccessTokenExpiresAt = DateTime.MinValue;

    private static string E(string? value) => WebUtility.HtmlEncode(value ?? string.Empty);
    public async Task SendOrderConfirmationAsync(
        string toEmail,
        string toName,
        Guid orderId,
        string orderNumber,
        List<OrderItemInfo> items,
        decimal totalPrice)
    {
        var subject = $"Xác nhận đơn hàng #{orderNumber}";

        var itemRows = string.Join("\n", items.Select(i =>
            $"""
            <tr>
                <td style="padding:8px;border:1px solid #ddd;">{E(i.ProductName)}</td>
                <td style="padding:8px;border:1px solid #ddd;text-align:center;">{i.Quantity}</td>
                <td style="padding:8px;border:1px solid #ddd;text-align:right;">{i.UnitPrice:N0} ₫</td>
                <td style="padding:8px;border:1px solid #ddd;text-align:right;">{i.UnitPrice * i.Quantity:N0} ₫</td>
            </tr>
            """));

        var body = $"""
            <html><body style="font-family:Arial,sans-serif;color:#333;">
            <h2 style="color:#e53935;">SmartShop — Xác nhận đơn hàng</h2>
            <p>Xin chào <strong>{E(toName)}</strong>,</p>
            <p>Đơn hàng <strong>#{E(orderNumber)}</strong> của bạn đã được đặt thành công!</p>
            <table style="border-collapse:collapse;width:100%;margin:16px 0;">
                <thead>
                    <tr style="background:#f5f5f5;">
                        <th style="padding:8px;border:1px solid #ddd;text-align:left;">Sản phẩm</th>
                        <th style="padding:8px;border:1px solid #ddd;">Số lượng</th>
                        <th style="padding:8px;border:1px solid #ddd;">Đơn giá</th>
                        <th style="padding:8px;border:1px solid #ddd;">Thành tiền</th>
                    </tr>
                </thead>
                <tbody>
                    {itemRows}
                </tbody>
                <tfoot>
                    <tr>
                        <td colspan="3" style="padding:8px;border:1px solid #ddd;text-align:right;font-weight:bold;">Tổng cộng:</td>
                        <td style="padding:8px;border:1px solid #ddd;text-align:right;font-weight:bold;color:#e53935;">{totalPrice:N0} ₫</td>
                    </tr>
                </tfoot>
            </table>
            <p>Cảm ơn bạn đã mua hàng tại SmartShop!</p>
            </body></html>
            """;

        await SendAsync(toEmail, toName, subject, body);
    }

    public async Task SendOrderStatusUpdateAsync(
        string toEmail,
        string toName,
        Guid orderId,
        string orderNumber,
        string newStatus)
    {
        var subject = $"Cập nhật đơn hàng #{orderNumber}";

        var statusLabel = newStatus switch
        {
            "Pending" => "Chờ xác nhận",
            "Confirmed" => "Đã xác nhận",
            "Processing" => "Đang xử lý",
            "Shipped" => "Đang giao hàng",
            "Delivered" => "Đã giao hàng",
            "Returned" => "Đã trả hàng",
            "Cancelled" => "Đã hủy",
            "Refunded" => "Đã hoàn tiền",
            _ => newStatus
        };

        var body = $"""
            <html><body style="font-family:Arial,sans-serif;color:#333;">
            <h2 style="color:#e53935;">SmartShop — Cập nhật đơn hàng</h2>
            <p>Xin chào <strong>{E(toName)}</strong>,</p>
            <p>Đơn hàng <strong>#{E(orderNumber)}</strong> của bạn đã được cập nhật:</p>
            <p style="font-size:18px;font-weight:bold;color:#1976d2;">Trạng thái: {E(statusLabel)}</p>
            <p>Cảm ơn bạn đã mua hàng tại SmartShop!</p>
            </body></html>
            """;

        await SendAsync(toEmail, toName, subject, body);
    }

    public async Task SendReturnApprovedAsync(
        string toEmail,
        string toName,
        Guid orderId,
        string orderNumber,
        decimal refundAmount,
        string? adminNote)
    {
        var subject = $"Yêu cầu trả hàng #{orderNumber} được duyệt";

        var adminNoteHtml = string.IsNullOrWhiteSpace(adminNote)
            ? string.Empty
            : $"<p><strong>Ghi chú:</strong> {E(adminNote)}</p>";

        var body = $"""
            <html><body style="font-family:Arial,sans-serif;color:#333;">
            <h2 style="color:#2e7d32;">SmartShop — Yêu cầu trả hàng được duyệt</h2>
            <p>Xin chào <strong>{E(toName)}</strong>,</p>
            <p>Yêu cầu trả hàng cho đơn hàng <strong>#{E(orderNumber)}</strong> của bạn đã được duyệt!</p>
            <p style="font-size:16px;font-weight:bold;color:#2e7d32;">
                Số tiền hoàn: <span style="font-size:20px;">{refundAmount:N0} ₫</span>
            </p>
            {adminNoteHtml}
            <p>Tiền hoàn sẽ được gửi về tài khoản của bạn trong 3-5 ngày làm việc.</p>
            <p>Cảm ơn bạn đã sử dụng dịch vụ của SmartShop!</p>
            </body></html>
            """;

        await SendAsync(toEmail, toName, subject, body);
    }

    public async Task SendReturnRejectedAsync(
        string toEmail,
        string toName,
        Guid orderId,
        string orderNumber,
        string adminNote)
    {
        var subject = $"Yêu cầu trả hàng #{orderNumber} bị từ chối";

        var body = $"""
            <html><body style="font-family:Arial,sans-serif;color:#333;">
            <h2 style="color:#c62828;">SmartShop — Yêu cầu trả hàng bị từ chối</h2>
            <p>Xin chào <strong>{E(toName)}</strong>,</p>
            <p>Rất tiếc, yêu cầu trả hàng cho đơn hàng <strong>#{E(orderNumber)}</strong> của bạn đã bị từ chối.</p>
            <p><strong>Lý do:</strong></p>
            <p style="background:#f5f5f5;padding:12px;border-left:4px solid #c62828;">{E(adminNote)}</p>
            <p>Nếu bạn có bất kỳ câu hỏi, vui lòng liên hệ đội hỗ trợ của chúng tôi.</p>
            <p>Cảm ơn bạn đã sử dụng dịch vụ của SmartShop!</p>
            </body></html>
            """;

        await SendAsync(toEmail, toName, subject, body);
    }

    public async Task SendPasswordResetAsync(
        string toEmail,
        string toName,
        string tempPassword)
    {
        var subject = "SmartShop — Đặt lại mật khẩu";

        var body = $"""
            <html><body style="font-family:Arial,sans-serif;color:#333;">
            <h2 style="color:#e53935;">SmartShop — Đặt lại mật khẩu</h2>
            <p>Xin chào <strong>{E(toName)}</strong>,</p>
            <p>Quản trị viên đã yêu cầu đặt lại mật khẩu của tài khoản bạn.</p>
            <p>Dưới đây là mật khẩu tạm thời của bạn:</p>
            <p style="font-size:18px;font-weight:bold;background:#f5f5f5;padding:12px;border-left:4px solid #e53935;font-family:monospace;">
                {E(tempPassword)}
            </p>
            <p style="color:#d32f2f;font-weight:bold;">Lưu ý:</p>
            <ul>
                <li>Mật khẩu tạm thời này chỉ có hiệu lực một lần.</li>
                <li>Vui lòng đăng nhập với mật khẩu này và thay đổi thành mật khẩu của riêng bạn.</li>
                <li>Nếu bạn không yêu cầu điều này, vui lòng liên hệ với đội hỗ trợ ngay lập tức.</li>
            </ul>
            <p>Cảm ơn bạn đã sử dụng dịch vụ của SmartShop!</p>
            </body></html>
            """;

        await SendAsync(toEmail, toName, subject, body);
    }

    public async Task SendEmailVerificationAsync(
        string toEmail,
        string toName,
        string otpCode)
    {
        var subject = "SmartShop — Xác thực email";

        var body = $"""
            <html><body style="font-family:Arial,sans-serif;color:#333;">
            <h2 style="color:#e53935;">SmartShop — Xác thực email</h2>
            <p>Xin chào <strong>{E(toName)}</strong>,</p>
            <p>Mã xác thực email của bạn là:</p>
            <p style="font-size:28px;font-weight:bold;letter-spacing:6px;background:#f5f5f5;padding:14px 18px;border-left:4px solid #e53935;font-family:monospace;display:inline-block;">
                {E(otpCode)}
            </p>
            <p>Mã có hiệu lực trong <strong>10 phút</strong>. Nếu bạn không đăng ký tài khoản, hãy bỏ qua email này.</p>
            <p>Cảm ơn bạn đã sử dụng SmartShop!</p>
            </body></html>
            """;

        // Khi chưa cấu hình provider (dev), ghi OTP ra log để vẫn test được luồng xác thực.
        if (!IsConfigured())
        {
            logger.LogWarning(
                "Email disabled. Verification OTP for {ToEmail}: {Otp}", toEmail, otpCode);
            return;
        }

        await SendAsync(toEmail, toName, subject, body);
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

    private async Task SendAsync(string toEmail, string toName, string subject, string htmlBody)
    {
        if (!IsConfigured())
        {
            logger.LogInformation("Email skipped (disabled or provider not configured): {Subject}", subject);
            return;
        }

        var provider = configuration.GetValue<string>("Email:Provider") ?? "SMTP";
        var fromName = configuration["Email:FromName"] ?? "SmartShop";
        var fromAddress = configuration["Email:FromAddress"]
            ?? configuration["Email:Username"]
            ?? string.Empty;

        if (provider.Equals("Brevo", StringComparison.OrdinalIgnoreCase))
            await SendViaBrevoAsync(toEmail, toName, subject, htmlBody, fromName, fromAddress);
        else if (provider.Equals("Resend", StringComparison.OrdinalIgnoreCase))
            await SendViaResendAsync(toEmail, toName, subject, htmlBody, fromName, fromAddress);
        else if (provider.Equals("Mailjet", StringComparison.OrdinalIgnoreCase))
            await SendViaMailjetAsync(toEmail, toName, subject, htmlBody, fromName, fromAddress);
        else if (provider.Equals("Gmail", StringComparison.OrdinalIgnoreCase))
            await SendViaGmailAsync(toEmail, toName, subject, htmlBody, fromName, fromAddress);
        else
            await SendViaSmtpAsync(toEmail, toName, subject, htmlBody, fromName, fromAddress);

        logger.LogInformation("Email đã gửi tới {ToEmail}: {Subject}", toEmail, subject);
    }

    private async Task SendViaBrevoAsync(
        string toEmail, string toName, string subject, string htmlBody,
        string fromName, string fromAddress)
    {
        var payload = new
        {
            sender = new { name = fromName, email = fromAddress },
            to = new[] { new { email = toEmail, name = toName } },
            subject,
            htmlContent = htmlBody
        };

        using var request = new HttpRequestMessage(HttpMethod.Post, "https://api.brevo.com/v3/smtp/email")
        {
            Content = JsonContent.Create(payload)
        };
        request.Headers.Add("api-key", configuration["Email:ApiKey"]);

        using var client = httpClientFactory.CreateClient("Email");
        using var response = await client.SendAsync(request);
        await EnsureSuccessAsync(response, "Brevo");
    }

    private async Task SendViaResendAsync(
        string toEmail, string toName, string subject, string htmlBody,
        string fromName, string fromAddress)
    {
        var payload = new
        {
            from = $"{fromName} <{fromAddress}>",
            to = new[] { toEmail },
            subject,
            html = htmlBody
        };

        using var request = new HttpRequestMessage(HttpMethod.Post, "https://api.resend.com/emails")
        {
            Content = JsonContent.Create(payload)
        };
        request.Headers.Authorization =
            new AuthenticationHeaderValue("Bearer", configuration["Email:ApiKey"]);

        using var client = httpClientFactory.CreateClient("Email");
        using var response = await client.SendAsync(request);
        await EnsureSuccessAsync(response, "Resend");
    }

    private async Task SendViaMailjetAsync(
        string toEmail, string toName, string subject, string htmlBody,
        string fromName, string fromAddress)
    {
        var payload = new
        {
            Messages = new[]
            {
                new
                {
                    From = new { Email = fromAddress, Name = fromName },
                    To = new[] { new { Email = toEmail, Name = toName } },
                    Subject = subject,
                    HTMLPart = htmlBody
                }
            }
        };

        using var request = new HttpRequestMessage(HttpMethod.Post, "https://api.mailjet.com/v3.1/send")
        {
            Content = JsonContent.Create(payload)
        };
        // Mailjet dùng HTTP Basic Auth: API Key làm username, Secret Key làm password.
        var credentials = $"{configuration["Email:ApiKey"]}:{configuration["Email:SecretKey"]}";
        request.Headers.Authorization = new AuthenticationHeaderValue(
            "Basic", Convert.ToBase64String(Encoding.UTF8.GetBytes(credentials)));

        using var client = httpClientFactory.CreateClient("Email");
        using var response = await client.SendAsync(request);
        await EnsureSuccessAsync(response, "Mailjet");
    }

    private async Task SendViaGmailAsync(
        string toEmail, string toName, string subject, string htmlBody,
        string fromName, string fromAddress)
    {
        // Gmail API: POST https://gmail.googleapis.com/gmail/v1/users/me/messages/send
        // payload { raw: "<base64url RFC-2822 message>" }, Authorization: Bearer <access token>.
        var message = new MimeMessage();
        message.From.Add(new MailboxAddress(fromName, fromAddress));
        message.To.Add(new MailboxAddress(toName, toEmail));
        message.Subject = subject;
        message.Body = new TextPart("html") { Text = htmlBody };

        byte[] rawBytes;
        using (var stream = new MemoryStream())
        {
            await message.WriteToAsync(stream);
            rawBytes = stream.ToArray();
        }

        var payload = new
        {
            raw = Base64UrlEncode(rawBytes)
        };

        using var request = new HttpRequestMessage(
            HttpMethod.Post, "https://gmail.googleapis.com/gmail/v1/users/me/messages/send")
        {
            Content = JsonContent.Create(payload)
        };
        request.Headers.Authorization =
            new AuthenticationHeaderValue("Bearer", await GetGmailAccessTokenAsync());

        using var client = httpClientFactory.CreateClient("Email");
        using var response = await client.SendAsync(request);
        await EnsureSuccessAsync(response, "Gmail");
    }

    private sealed record GmailTokenResponse(
        [property: JsonPropertyName("access_token")] string AccessToken,
        [property: JsonPropertyName("expires_in")] int ExpiresIn);

    /// <summary>
    /// Lấy access token từ refresh token qua OAuth2 (grant_type=refresh_token).
    /// Cache theo process (với buffer 2 phút trước hạn) để không gọi lại mỗi lần gửi.
    /// </summary>
    private async Task<string> GetGmailAccessTokenAsync()
    {
        if (!string.IsNullOrEmpty(s_gmailAccessToken)
            && DateTime.UtcNow < s_gmailAccessTokenExpiresAt.AddMinutes(-2))
        {
            return s_gmailAccessToken;
        }

        await s_gmailTokenLock.WaitAsync();
        try
        {
            if (!string.IsNullOrEmpty(s_gmailAccessToken)
                && DateTime.UtcNow < s_gmailAccessTokenExpiresAt.AddMinutes(-2))
            {
                return s_gmailAccessToken;
            }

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
            using var response = await client.SendAsync(request);

            var token = await response.Content.ReadFromJsonAsync<GmailTokenResponse>();
            if (response.IsSuccessStatusCode && token is not null && !string.IsNullOrEmpty(token.AccessToken))
            {
                s_gmailAccessToken = token.AccessToken;
                s_gmailAccessTokenExpiresAt = DateTime.UtcNow.AddSeconds(token.ExpiresIn);
                return token.AccessToken;
            }

            var tokenError = await response.Content.ReadAsStringAsync();
            logger.LogError("Gmail OAuth token failed ({StatusCode}): {Body}",
                (int)response.StatusCode, tokenError);
            throw new HttpRequestException(
                $"Gmail OAuth token refresh failed: {(int)response.StatusCode}");
        }
        finally
        {
            s_gmailTokenLock.Release();
        }
    }

    private static string Base64UrlEncode(byte[] bytes)
    {
        var base64 = Convert.ToBase64String(bytes);
        return base64.Replace('+', '-').Replace('/', '_').TrimEnd('=');
    }

    private async Task EnsureSuccessAsync(HttpResponseMessage response, string provider)
    {
        if (response.IsSuccessStatusCode) return;

        var error = await response.Content.ReadAsStringAsync();
        logger.LogError("Email provider {Provider} failed ({StatusCode}): {Body}",
            provider, (int)response.StatusCode, error);
        response.EnsureSuccessStatusCode();
    }

    private async Task SendViaSmtpAsync(
        string toEmail, string toName, string subject, string htmlBody,
        string fromName, string fromAddress)
    {
        var host = configuration["Email:SmtpHost"]!;
        var port = int.Parse(configuration["Email:SmtpPort"] ?? "587");
        var username = configuration["Email:Username"] ?? string.Empty;
        var password = configuration["Email:Password"] ?? string.Empty;

        var message = new MimeMessage();
        message.From.Add(new MailboxAddress(fromName, fromAddress));
        message.To.Add(new MailboxAddress(toName, toEmail));
        message.Subject = subject;
        message.Body = new TextPart("html") { Text = htmlBody };

        using var client = new SmtpClient();
        await client.ConnectAsync(host, port, SecureSocketOptions.StartTls);
        await client.AuthenticateAsync(username, password);
        await client.SendAsync(message);
        await client.DisconnectAsync(true);
    }
}
