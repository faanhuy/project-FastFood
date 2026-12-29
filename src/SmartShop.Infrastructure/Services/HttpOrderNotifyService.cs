using System.Net.Http.Json;
using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.Logging;
using SmartShop.Application.Common.Interfaces;

namespace SmartShop.Infrastructure.Services;

/// <summary>
/// Gọi trực tiếp Notification Service qua HTTP/1.1 để gửi thông báo đơn hàng
/// (fallback khi Kafka tắt). Tái dùng named HttpClient "Notification".
/// </summary>
public sealed class HttpOrderNotifyService(
    IHttpClientFactory httpClientFactory,
    IConfiguration configuration,
    ILogger<HttpOrderNotifyService> logger) : IOrderNotifyService
{
    private readonly HttpClient _client = httpClientFactory.CreateClient("Notification");
    private readonly string? _apiKey = configuration["Internal:ApiKey"];

    public async Task NotifyAsync(
        Guid userId,
        string eventType,
        string titleKey,
        string messageKey,
        string? paramsJson,
        Guid? orderId = null,
        string? userEmail = null,
        string? userName = null,
        decimal? amount = null,
        string? paymentMethod = null,
        string? reason = null,
        string? orderNumber = null,
        IReadOnlyList<OrderNotifyItem>? items = null,
        CancellationToken ct = default)
    {
        var body = new
        {
            userId,
            eventType,
            titleKey,
            messageKey,
            paramsJson,
            orderId,
            userEmail,
            userName,
            amount,
            paymentMethod,
            reason,
            orderNumber,
            items
        };

        try
        {
            using var request = new HttpRequestMessage(HttpMethod.Post, "/api/internal/notify");
            if (!string.IsNullOrWhiteSpace(_apiKey))
                request.Headers.Add("X-Internal-Api-Key", _apiKey);
            request.Content = JsonContent.Create(body);

            using var response = await _client.SendAsync(request, ct);

            if (!response.IsSuccessStatusCode)
            {
                var errorBody = await response.Content.ReadAsStringAsync(ct);
                logger.LogWarning(
                    "Order notify failed ({StatusCode}): {Body}",
                    (int)response.StatusCode, errorBody);
                return; // swallow lỗi: không làm thất bại luồng chính
            }

            logger.LogInformation("Order notified: {EventType} for order {OrderId}.", eventType, orderId);
        }
        catch (OperationCanceledException) when (!ct.IsCancellationRequested)
        {
            logger.LogWarning("Order notify timed out.");
        }
        catch (HttpRequestException ex)
        {
            logger.LogWarning(ex, "Order notify network error.");
        }
    }
}
