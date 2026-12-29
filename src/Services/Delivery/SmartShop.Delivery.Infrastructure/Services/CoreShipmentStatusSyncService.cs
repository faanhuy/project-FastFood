using System.Net.Http.Json;
using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.Logging;
using SmartShop.Contracts.Events;
using SmartShop.Delivery.Application.Common.Interfaces;

namespace SmartShop.Delivery.Infrastructure.Services;

/// <summary>
/// Gọi Core API để sync trạng thái shipment khi Kafka tắt.
/// Swallow lỗi để không làm fail luồng cập nhật trạng thái shipment.
/// </summary>
public sealed class CoreShipmentStatusSyncService(
    IHttpClientFactory httpClientFactory,
    IConfiguration configuration,
    ILogger<CoreShipmentStatusSyncService> logger) : ICoreShipmentStatusSyncService
{
    private readonly HttpClient _client = httpClientFactory.CreateClient("Core");
    private readonly string? _apiKey = configuration["Internal:ApiKey"];

    public async Task SyncAsync(ShipmentStatusChangedIntegrationEvent evt, CancellationToken ct = default)
    {
        var coreApiUrl = configuration["Internal:CoreApiUrl"];
        if (string.IsNullOrWhiteSpace(coreApiUrl))
            return; // không cấu hình thì bỏ qua

        try
        {
            using var request = new HttpRequestMessage(HttpMethod.Post, "/api/internal/shipment-status");
            if (!string.IsNullOrWhiteSpace(_apiKey))
                request.Headers.Add("X-Internal-Api-Key", _apiKey);
            request.Content = JsonContent.Create(evt);

            using var response = await _client.SendAsync(request, ct);
            if (!response.IsSuccessStatusCode)
            {
                var body = await response.Content.ReadAsStringAsync(ct);
                logger.LogWarning("Core shipment status sync failed ({StatusCode}): {Body}", (int)response.StatusCode, body);
                return;
            }

            logger.LogInformation("Synced shipment status to Core. OrderId={OrderId} Status={Status}", evt.OrderId, evt.ToStatus);
        }
        catch (OperationCanceledException) when (!ct.IsCancellationRequested)
        {
            logger.LogWarning("Core shipment status sync timed out. OrderId={OrderId}", evt.OrderId);
        }
        catch (HttpRequestException ex)
        {
            logger.LogWarning(ex, "Core shipment status sync network error. OrderId={OrderId}", evt.OrderId);
        }
    }
}
