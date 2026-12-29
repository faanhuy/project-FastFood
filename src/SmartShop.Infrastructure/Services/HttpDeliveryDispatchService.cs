using System.Net.Http.Json;
using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.Logging;
using SmartShop.Application.Common.Interfaces;

namespace SmartShop.Infrastructure.Services;

/// <summary>
/// Gọi trực tiếp Delivery Service qua HTTP/1.1 để tạo vận đơn (fallback khi Kafka tắt).
/// Tái dùng named HttpClient "Delivery".
/// </summary>
public sealed class HttpDeliveryDispatchService(
    IHttpClientFactory httpClientFactory,
    IConfiguration configuration,
    ILogger<HttpDeliveryDispatchService> logger) : IDeliveryDispatchService
{
    private readonly HttpClient _client = httpClientFactory.CreateClient("Delivery");
    private readonly string? _apiKey = configuration["Internal:ApiKey"];

    public async Task DispatchOrderAsync(DeliveryDispatchRequest dispatch, CancellationToken ct = default)
    {
        var body = new
        {
            eventId = dispatch.EventId,
            orderId = dispatch.OrderId,
            userId = dispatch.UserId,
            storeId = dispatch.StoreId,
            orderCode = dispatch.OrderCode,
            codAmount = dispatch.CodAmount,
            recipientName = dispatch.RecipientName,
            recipientPhone = dispatch.RecipientPhone,
            addressLine = dispatch.AddressLine,
            wardName = dispatch.WardName,
            provinceName = dispatch.ProvinceName,
            itemCount = dispatch.ItemCount,
            totalAmount = dispatch.TotalAmount,
            occurredAt = dispatch.OccurredAt
        };

        try
        {
            using var request = new HttpRequestMessage(HttpMethod.Post, "/api/internal/shipments/ready");
            if (!string.IsNullOrWhiteSpace(_apiKey))
                request.Headers.Add("X-Internal-Api-Key", _apiKey);
            request.Content = JsonContent.Create(body);

            using var response = await _client.SendAsync(request, ct);
            if (!response.IsSuccessStatusCode)
            {
                var errorBody = await response.Content.ReadAsStringAsync(ct);
                logger.LogWarning("Delivery dispatch failed ({StatusCode}): {Body}", (int)response.StatusCode, errorBody);
                return;
            }

            logger.LogInformation("Delivery dispatched for order {OrderId}.", dispatch.OrderId);
        }
        catch (OperationCanceledException) when (!ct.IsCancellationRequested)
        {
            logger.LogWarning("Delivery dispatch timed out for order {OrderId}.", dispatch.OrderId);
        }
        catch (HttpRequestException ex)
        {
            logger.LogWarning(ex, "Delivery dispatch network error for order {OrderId}.", dispatch.OrderId);
        }
    }
}
