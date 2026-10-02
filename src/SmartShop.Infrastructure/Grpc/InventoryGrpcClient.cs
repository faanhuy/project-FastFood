using Grpc.Core;
using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.Logging;
using Polly;
using Polly.CircuitBreaker;
using Polly.Retry;
using SmartShop.Application.Common.Interfaces;
using SmartShop.Contracts.Grpc.Inventory;
using SmartShop.Domain.Common.Exceptions;

namespace SmartShop.Infrastructure.Grpc;

/// <summary>
/// Bọc generated <see cref="InventoryGrpc.InventoryGrpcClient"/>: dịch record ↔ proto (Guid ↔ string),
/// áp deadline cứng cho mọi call và đổi <see cref="RpcException"/> thành exception domain của Core
/// để <c>ExceptionHandlingMiddleware</c> xử lý như mọi lỗi khác.
/// </summary>
public class InventoryGrpcClient(
    InventoryGrpc.InventoryGrpcClient client,
    IConfiguration configuration,
    ILogger<InventoryGrpcClient> logger) : IInventoryClient
{
    // Deadline cứng: Inventory chậm/chết thì fail rõ ràng, không để request của FE treo. Mặc định 3 giây.
    // Grpc:InventoryTimeoutSeconds cho phép nới ra khi debug Inventory (đứng ở breakpoint quá deadline là cuộc gọi bị hủy).
    private readonly TimeSpan _callTimeout =
        TimeSpan.FromSeconds(Math.Max(1, configuration.GetValue("Grpc:InventoryTimeoutSeconds", 3)));

    public async Task<ReserveStockOutcome> CheckAndReserveStockAsync(
        Guid orderId, IReadOnlyList<InventoryStockLine> items, CancellationToken ct = default)
    {
        var request = new ReserveStockRequest { OrderId = orderId.ToString() };
        request.Items.AddRange(items.Select(i =>
        {
            var item = new StockItem
            {
                ProductId = i.ProductId.ToString(),
                StoreId = i.StoreId.ToString(),
                Quantity = i.Quantity
            };

            // optional field: chỉ gán khi có size để phía server phân biệt "không size" với "có size"
            if (i.SizeId.HasValue)
                item.SizeId = i.SizeId.Value.ToString();

            return item;
        }));

        var response = await InvokeAsync(
            nameof(CheckAndReserveStockAsync), "StockReservation", orderId,
            deadline => client.CheckAndReserveStockAsync(request, deadline: deadline, cancellationToken: ct).ResponseAsync,
            ct);

        var results = response.Results.Select(r => new InventoryStockLineResult(
            Guid.Parse(r.ProductId),
            r.HasSizeId ? Guid.Parse(r.SizeId) : null,
            r.Reserved,
            r.AvailableQuantity)).ToList();

        return new ReserveStockOutcome(response.Success, results);
    }

    public async Task ReleaseStockAsync(Guid orderId, CancellationToken ct = default)
    {
        var request = new ReleaseStockRequest { OrderId = orderId.ToString() };

        await InvokeAsync(
            nameof(ReleaseStockAsync), "StockReservation", orderId,
            deadline => client.ReleaseStockAsync(request, deadline: deadline, cancellationToken: ct).ResponseAsync,
            ct);
    }

    public async Task ConfirmStockAsync(Guid orderId, CancellationToken ct = default)
    {
        var request = new ConfirmStockRequest { OrderId = orderId.ToString() };

        await InvokeAsync(
            nameof(ConfirmStockAsync), "StockReservation", orderId,
            deadline => client.ConfirmStockAsync(request, deadline: deadline, cancellationToken: ct).ResponseAsync,
            ct);
    }

    public async Task<int> GetStockLevelAsync(
        Guid productId, Guid storeId, Guid? sizeId, CancellationToken ct = default)
    {
        var request = new GetStockLevelRequest
        {
            ProductId = productId.ToString(),
            StoreId = storeId.ToString()
        };
        if (sizeId.HasValue)
            request.SizeId = sizeId.Value.ToString();

        var response = await InvokeAsync(
            nameof(GetStockLevelAsync), "InventoryItem",
            sizeId.HasValue ? $"{storeId}/{productId}/{sizeId}" : $"{storeId}/{productId}",
            deadline => client.GetStockLevelAsync(request, deadline: deadline, cancellationToken: ct).ResponseAsync,
            ct);

        return response.AvailableQuantity;
    }

    public async Task<IReadOnlyDictionary<Guid, int>> GetProductLevelStockAsync(
        Guid storeId, IReadOnlyList<Guid> productIds, CancellationToken ct = default)
    {
        var request = new GetProductLevelStockRequest { StoreId = storeId.ToString() };
        request.ProductIds.AddRange(productIds.Select(id => id.ToString()));

        // Server trả 0 cho sản phẩm thiếu dòng tồn nên NotFound không xảy ra ở call này
        var response = await InvokeAsync(
            nameof(GetProductLevelStockAsync), "InventoryItem", storeId,
            deadline => client.GetProductLevelStockAsync(request, deadline: deadline, cancellationToken: ct).ResponseAsync,
            ct);

        return response.Items.ToDictionary(i => Guid.Parse(i.ProductId), i => i.AvailableQuantity);
    }

    public async Task<IReadOnlyList<(Guid SizeId, int AvailableQuantity)>> GetProductSizeStockAsync(
        Guid storeId, Guid productId, CancellationToken ct = default)
    {
        var request = new GetProductSizeStockRequest
        {
            StoreId = storeId.ToString(),
            ProductId = productId.ToString()
        };

        var response = await InvokeAsync(
            nameof(GetProductSizeStockAsync), "InventoryItem", $"{storeId}/{productId}",
            deadline => client.GetProductSizeStockAsync(request, deadline: deadline, cancellationToken: ct).ResponseAsync,
            ct);

        return response.Items.Select(i => (Guid.Parse(i.SizeId), i.AvailableQuantity)).ToList();
    }

    /// <summary>
    /// Chạy 1 call với deadline và dịch lỗi gRPC → exception domain:
    /// Unavailable/DeadlineExceeded → ServiceUnavailable (503) — fail-safe, không bao giờ coi như "còn hàng";
    /// NotFound → NotFound (404); FailedPrecondition → Conflict (409, Detail chính là message key của Inventory);
    /// các status khác (InvalidArgument, Internal…) để nguyên RpcException → middleware trả 500 và log.
    /// </summary>
    private async Task<TResponse> InvokeAsync<TResponse>(
        string operation,
        string notFoundEntity,
        object notFoundKey,
        Func<DateTime, Task<TResponse>> call,
        CancellationToken ct)
    {
        try
        {
            return await _resilience.ExecuteAsync(
                    async token => await call(DateTime.UtcNow.Add(_callTimeout)), ct);
        }
        catch (RpcException ex) when (ex.StatusCode == StatusCode.Cancelled && ct.IsCancellationRequested)
        {
            // Caller huỷ (client ngắt kết nối) — không phải lỗi của Inventory
            throw new OperationCanceledException(ct);
        }
        catch (RpcException ex) when (ex.StatusCode is StatusCode.Unavailable or StatusCode.DeadlineExceeded)
        {
            logger.LogError(ex, "Inventory gRPC {Operation} failed: {Status}", operation, ex.StatusCode);
            throw new ServiceUnavailableException($"Inventory service unavailable ({ex.StatusCode}).");
        }
        catch (RpcException ex) when (ex.StatusCode == StatusCode.NotFound)
        {
            throw new NotFoundException(notFoundEntity, notFoundKey);
        }
        catch (RpcException ex) when (ex.StatusCode == StatusCode.FailedPrecondition)
        {
            throw new ConflictException(ex.Status.Detail, null);
        }
        catch (BrokenCircuitException)
        {
            logger.LogWarning("Inventory circuit OPEN — fail fast {Operation}", operation);
            throw new ServiceUnavailableException("Inventory temporarily unavailable (circuit open).");
        }
    }
    // static: circuit breaker phải chia sẻ state qua MỌI request để đếm lỗi tích luỹ.
    // InventoryGrpcClient đăng ký Scoped (mới mỗi request) nên nếu để instance field,
    // mỗi request sẽ có circuit riêng, reset liên tục → circuit không bao giờ mở.
    private static readonly ResiliencePipeline _resilience = new ResiliencePipelineBuilder()
    .AddRetry(new RetryStrategyOptions
    {
        // CHỈ retry lỗi tạm thời; KHÔNG retry 409 (FailedPrecondition=hết hàng) hay 404
        ShouldHandle = new PredicateBuilder().Handle<RpcException>(e =>
            e.StatusCode is StatusCode.Unavailable or StatusCode.DeadlineExceeded),
        MaxRetryAttempts = 2,
        BackoffType = DelayBackoffType.Exponential,
        UseJitter = true,
        Delay = TimeSpan.FromMilliseconds(200)
    })
    .AddCircuitBreaker(new CircuitBreakerStrategyOptions
    {
        ShouldHandle = new PredicateBuilder().Handle<RpcException>(e =>
            e.StatusCode is StatusCode.Unavailable or StatusCode.DeadlineExceeded),
        FailureRatio = 0.5,                       // 50% call fail trong cửa sổ
        MinimumThroughput = 5,                    // cần ≥5 call mới xét (tránh mở oan lúc vắng)
        SamplingDuration = TimeSpan.FromSeconds(30),
        BreakDuration = TimeSpan.FromSeconds(15),  // Open 15s rồi Half-Open thử lại
        OnOpened = args => { Console.WriteLine($"[CB] OPEN for {args.BreakDuration.TotalSeconds}s"); return default; },
        OnClosed = _ => { Console.WriteLine("[CB] CLOSED (recovered)"); return default; },
        OnHalfOpened = _ => { Console.WriteLine("[CB] HALF-OPEN (probing)"); return default; }
    })
    .Build();
}
