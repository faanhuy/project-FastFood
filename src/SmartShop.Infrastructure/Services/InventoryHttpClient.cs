using System.Net;
using System.Net.Http.Json;
using System.Text.Json;
using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.Logging;
using SmartShop.Application.Common.Interfaces;
using SmartShop.Domain.Common.Exceptions;

namespace SmartShop.Infrastructure.Services;

/// <summary>
/// REST bridge tới Inventory Service qua HTTP/HTTPS 1.1 (Render Free không chuyển gRPC h2c qua proxy).
/// Tái dùng cùng hợp đồng <see cref="IInventoryClient"/> và ánh xạ lỗi y hệt InventoryGrpcClient.
/// </summary>
public sealed class InventoryHttpClient(
    IHttpClientFactory httpClientFactory,
    IConfiguration configuration,
    ILogger<InventoryHttpClient> logger) : IInventoryClient
{
    private readonly HttpClient _client = httpClientFactory.CreateClient("Inventory");
    private readonly string? _apiKey = configuration["Internal:ApiKey"];

    public async Task<ReserveStockOutcome> CheckAndReserveStockAsync(
        Guid orderId, IReadOnlyList<InventoryStockLine> items, CancellationToken ct = default)
    {
        var body = new
        {
            orderId,
            items = items.Select(i => new { i.ProductId, i.StoreId, i.SizeId, i.Quantity }).ToList()
        };

        var response = await SendAsync<ReserveStockHttpResponse>(
            HttpMethod.Post, "/api/internal/stock/reserve", body,
            nameof(CheckAndReserveStockAsync), "InventoryItem", orderId, ct);

        return new ReserveStockOutcome(
            response.Success,
            response.Results.Select(r => new InventoryStockLineResult(
                r.ProductId, r.SizeId, r.Reserved, r.AvailableQuantity)).ToList());
    }

    public async Task ReleaseStockAsync(Guid orderId, CancellationToken ct = default)
        => await SendAsync<SuccessHttpResponse>(
            HttpMethod.Post, "/api/internal/stock/release", new { orderId },
            nameof(ReleaseStockAsync), "StockReservation", orderId, ct);

    public async Task ConfirmStockAsync(Guid orderId, CancellationToken ct = default)
        => await SendAsync<SuccessHttpResponse>(
            HttpMethod.Post, "/api/internal/stock/confirm", new { orderId },
            nameof(ConfirmStockAsync), "StockReservation", orderId, ct);

    public async Task<int> GetStockLevelAsync(
        Guid productId, Guid storeId, Guid? sizeId, CancellationToken ct = default)
    {
        var query = $"/api/internal/stock/level?productId={productId}&storeId={storeId}"
            + (sizeId.HasValue ? $"&sizeId={sizeId.Value}" : string.Empty);

        var response = await SendAsync<StockLevelHttpResponse>(
            HttpMethod.Get, query, null,
            nameof(GetStockLevelAsync), "InventoryItem",
            sizeId.HasValue ? $"{storeId}/{productId}/{sizeId}" : $"{storeId}/{productId}", ct);

        return response.AvailableQuantity;
    }

    public async Task<IReadOnlyDictionary<Guid, int>> GetProductLevelStockAsync(
        Guid storeId, IReadOnlyList<Guid> productIds, CancellationToken ct = default)
    {
        var response = await SendAsync<ProductLevelsHttpResponse>(
            HttpMethod.Post, "/api/internal/stock/product-levels",
            new { storeId, productIds = productIds.ToList() },
            nameof(GetProductLevelStockAsync), "InventoryItem", storeId, ct);

        return response.Items.ToDictionary(i => i.ProductId, i => i.AvailableQuantity);
    }

    public async Task<IReadOnlyList<(Guid SizeId, int AvailableQuantity)>> GetProductSizeStockAsync(
        Guid storeId, Guid productId, CancellationToken ct = default)
    {
        var response = await SendAsync<SizeLevelsHttpResponse>(
            HttpMethod.Get, $"/api/internal/stock/size-levels?storeId={storeId}&productId={productId}",
            null,
            nameof(GetProductSizeStockAsync), "InventoryItem", $"{storeId}/{productId}", ct);

        return response.Items.Select(i => (i.SizeId, i.AvailableQuantity)).ToList();
    }

    // JSON của REST bridge Inventory dùng camelCase (properties như success, results, items, ...).
    private static readonly JsonSerializerOptions JsonOptions = new()
    {
        PropertyNameCaseInsensitive = true
    };

    private async Task<TResponse> SendAsync<TResponse>(
        HttpMethod method,
        string path,
        object? body,
        string operation,
        string notFoundEntity,
        object notFoundKey,
        CancellationToken ct)
    {
        using var request = new HttpRequestMessage(method, path);
        if (!string.IsNullOrWhiteSpace(_apiKey))
            request.Headers.Add("X-Internal-Api-Key", _apiKey);
        if (body is not null)
            request.Content = JsonContent.Create(body);

        try
        {
            using var response = await _client.SendAsync(request, ct);

            if (response.StatusCode == HttpStatusCode.NotFound)
                throw new NotFoundException(notFoundEntity, notFoundKey);

            if (response.StatusCode == HttpStatusCode.Conflict)
            {
                var error = await response.Content.ReadFromJsonAsync<ConflictHttpResponse>(
                    JsonOptions, cancellationToken: ct);
                throw new ConflictException(error?.MessageKey ?? "error.inventory_conflict", null);
            }

            if (!response.IsSuccessStatusCode)
            {
                var errorBody = await response.Content.ReadAsStringAsync(ct);
                logger.LogError("Inventory HTTP {Operation} failed ({StatusCode}): {Body}",
                    operation, (int)response.StatusCode, errorBody);
                throw new ServiceUnavailableException(
                    $"Inventory service unavailable ({(int)response.StatusCode}).");
            }

            return await response.Content.ReadFromJsonAsync<TResponse>(
                    JsonOptions, cancellationToken: ct)
                ?? throw new ServiceUnavailableException("Empty response from Inventory service.");
        }
        catch (OperationCanceledException) when (!ct.IsCancellationRequested)
        {
            logger.LogError("Inventory HTTP {Operation} timed out", operation);
            throw new ServiceUnavailableException("Inventory service unavailable (timeout).");
        }
        catch (HttpRequestException ex)
        {
            logger.LogError(ex, "Inventory HTTP {Operation} network error", operation);
            throw new ServiceUnavailableException("Inventory service unavailable (network).");
        }
    }

    private sealed record SuccessHttpResponse(bool Success);
    private sealed record StockLevelHttpResponse(int AvailableQuantity);
    private sealed record ProductLevelsHttpResponse(List<ProductStockHttpItem> Items);
    private sealed record ProductStockHttpItem(Guid ProductId, int AvailableQuantity);
    private sealed record SizeLevelsHttpResponse(List<SizeStockHttpItem> Items);
    private sealed record SizeStockHttpItem(Guid SizeId, int AvailableQuantity);
    private sealed record ReserveStockHttpResponse(bool Success, List<ReserveStockResultItem> Results);
    private sealed record ReserveStockResultItem(
        Guid ProductId, Guid? SizeId, bool Reserved, int AvailableQuantity);
    private sealed record ConflictHttpResponse(string? MessageKey);
}
