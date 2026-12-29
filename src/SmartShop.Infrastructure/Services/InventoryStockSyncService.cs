using System.Net.Http.Json;
using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.Logging;
using SmartShop.Application.Common.Interfaces;
using SmartShop.Domain.Interfaces;

namespace SmartShop.Infrastructure.Services;

/// <summary>
/// Gọi trực tiếp Inventory Service qua HTTP/1.1 để đồng bộ tồn kho (fallback khi Kafka tắt).
/// Tái dùng cùng named HttpClient "Inventory" với <see cref="InventoryHttpClient"/>.
/// </summary>
public sealed class InventoryStockSyncService(
    IHttpClientFactory httpClientFactory,
    IConfiguration configuration,
    ILogger<InventoryStockSyncService> logger) : IInventoryStockSyncService
{
    private readonly HttpClient _client = httpClientFactory.CreateClient("Inventory");
    private readonly string? _apiKey = configuration["Internal:ApiKey"];

    public async Task SyncAsync(
        IReadOnlyList<StoreStockSyncLine> lines,
        CancellationToken ct = default)
    {
        if (lines.Count == 0)
            return;

        var body = new
        {
            lines = lines.Select(l => new
            {
                storeId = l.StoreId,
                productId = l.ProductId,
                sizeId = l.SizeId,
                sku = $"auto-{l.ProductId:N}",
                quantity = l.Quantity
            }).ToList()
        };

        try
        {
            using var request = new HttpRequestMessage(HttpMethod.Post, "/api/internal/stock/sync");
            if (!string.IsNullOrWhiteSpace(_apiKey))
                request.Headers.Add("X-Internal-Api-Key", _apiKey);
            request.Content = JsonContent.Create(body);

            using var response = await _client.SendAsync(request, ct);

            if (!response.IsSuccessStatusCode)
            {
                var errorBody = await response.Content.ReadAsStringAsync(ct);
                logger.LogWarning(
                    "Inventory sync failed ({StatusCode}): {Body}",
                    (int)response.StatusCode, errorBody);
                return; // swallow lỗi: không làm thất bại luồng chính
            }

            logger.LogInformation("Inventory synced {Count} stock lines.", lines.Count);
        }
        catch (OperationCanceledException) when (!ct.IsCancellationRequested)
        {
            logger.LogWarning("Inventory sync timed out.");
        }
        catch (HttpRequestException ex)
        {
            logger.LogWarning(ex, "Inventory sync network error.");
        }
    }
}
