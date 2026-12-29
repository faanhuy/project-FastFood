using System.Security.Cryptography;
using System.Text;
using FluentValidation;
using MediatR;
using SmartShop.Inventory.Application.Features.Stock.Commands.ConfirmStock;
using SmartShop.Inventory.Application.Features.Stock.Commands.ReleaseStock;
using SmartShop.Inventory.Application.Features.Stock.Commands.ReserveStock;
using SmartShop.Inventory.Application.Features.Stock.Commands.SetStockLevels;
using SmartShop.Inventory.Application.Features.Stock.Queries.GetProductLevelStock;
using SmartShop.Inventory.Application.Features.Stock.Queries.GetProductSizeStock;
using SmartShop.Inventory.Application.Features.Stock.Queries.GetStockLevel;
using SmartShop.Inventory.Domain.Common.Exceptions;

namespace SmartShop.Inventory.API.Endpoints;

/// <summary>
/// REST bridge cho Core gọi Inventory qua HTTPS/HTTP1.1 (Render Free không chuyển gRPC qua proxy).
/// Dùng chung Command/Query với InventoryGrpcService — không nhân bản nghiệp vụ.
/// </summary>
public static class InternalStockEndpoints
{
    public static IEndpointRouteBuilder MapInternalStockEndpoints(this IEndpointRouteBuilder app)
    {
        var group = app.MapGroup("/api/internal/stock")
            .AddEndpointFilter(async (ctx, next) =>
            {
                var expected = ctx.HttpContext.RequestServices
                    .GetRequiredService<IConfiguration>()["Internal:ApiKey"];
                if (!string.IsNullOrWhiteSpace(expected))
                {
                    var provided = ctx.HttpContext.Request.Headers["X-Internal-Api-Key"].ToString();
                    var a = Encoding.UTF8.GetBytes(expected);
                    var b = Encoding.UTF8.GetBytes(provided);
                    if (a.Length != b.Length || !CryptographicOperations.FixedTimeEquals(a, b))
                        return Results.Unauthorized();
                }

                try
                {
                    return await next(ctx);
                }
                catch (NotFoundException ex)
                {
                    return Results.NotFound(new { message = ex.Message });
                }
                catch (ConflictException ex)
                {
                    return Results.Json(
                        new { messageKey = ex.MessageKey ?? ex.Message }, statusCode: StatusCodes.Status409Conflict);
                }
                catch (ValidationException ex)
                {
                    return Results.BadRequest(new { errors = ex.Errors.Select(e => e.ErrorMessage) });
                }
                catch (Exception ex)
                {
                    ctx.HttpContext.RequestServices
                        .GetRequiredService<ILoggerFactory>()
                        .CreateLogger("InternalStockEndpoints")
                        .LogError(ex, "Unhandled error in internal stock endpoint {Endpoint}",
                            ctx.HttpContext.Request.Path);
                    return Results.StatusCode(StatusCodes.Status500InternalServerError);
                }
            });

        group.MapPost("/reserve", async (
            ReserveStockHttpRequest request, ISender sender, CancellationToken ct) =>
        {
            var result = await sender.Send(new ReserveStockCommand(
                request.OrderId,
                request.Items.Select(i => new ReserveStockLine(i.ProductId, i.StoreId, i.SizeId, i.Quantity)).ToList()), ct);

            return Results.Ok(new ReserveStockHttpResponse(
                result.Success,
                result.Results.Select(r => new StockLevelHttpResult(
                    r.ProductId, r.SizeId, r.Reserved, r.AvailableQuantity)).ToList()));
        });

        group.MapPost("/release", async (OrderIdHttpRequest request, ISender sender, CancellationToken ct) =>
        {
            await sender.Send(new ReleaseStockCommand(request.OrderId), ct);
            return Results.Ok(new { success = true });
        });

        group.MapPost("/confirm", async (OrderIdHttpRequest request, ISender sender, CancellationToken ct) =>
        {
            await sender.Send(new ConfirmStockCommand(request.OrderId), ct);
            return Results.Ok(new { success = true });
        });

        group.MapGet("/level", async (
            Guid productId, Guid storeId, Guid? sizeId, ISender sender, CancellationToken ct) =>
        {
            var level = await sender.Send(new GetStockLevelQuery(productId, storeId, sizeId), ct);
            return Results.Ok(new { availableQuantity = level });
        });

        group.MapPost("/product-levels", async (
            ProductLevelsHttpRequest request, ISender sender, CancellationToken ct) =>
        {
            var levels = await sender.Send(new GetProductLevelStockQuery(request.StoreId, request.ProductIds), ct);
            return Results.Ok(new ProductLevelsHttpResponse(
                levels.Select(kv => new ProductStockHttpItem(kv.Key, kv.Value)).ToList()));
        });

        group.MapPost("/sync", async (
            StockSyncHttpRequest request, ISender sender, CancellationToken ct) =>
        {
            await sender.Send(new SetStockLevelsCommand(
                Guid.NewGuid(),
                request.Lines.Select(l => new SetStockLevelLine(
                    l.StoreId, l.ProductId, l.SizeId, l.Sku, l.Quantity)).ToList()), ct);

            return Results.Ok(new { success = true });
        });

        group.MapGet("/size-levels", async (
            Guid storeId, Guid productId, ISender sender, CancellationToken ct) =>
        {
            var lines = await sender.Send(new GetProductSizeStockQuery(storeId, productId), ct);
            return Results.Ok(new SizeLevelsHttpResponse(
                lines.Select(l => new SizeStockHttpItem(l.SizeId, l.Sellable)).ToList()));
        });

        return app;
    }
}

public record ReserveStockHttpLine(Guid ProductId, Guid StoreId, Guid? SizeId, int Quantity);
public record ReserveStockHttpRequest(Guid OrderId, List<ReserveStockHttpLine> Items);
public record StockLevelHttpResult(Guid ProductId, Guid? SizeId, bool Reserved, int AvailableQuantity);
public record ReserveStockHttpResponse(bool Success, List<StockLevelHttpResult> Results);
public record OrderIdHttpRequest(Guid OrderId);
public record ProductLevelsHttpRequest(Guid StoreId, List<Guid> ProductIds);
public record ProductStockHttpItem(Guid ProductId, int AvailableQuantity);
public record ProductLevelsHttpResponse(List<ProductStockHttpItem> Items);
public record SizeStockHttpItem(Guid SizeId, int AvailableQuantity);
public record SizeLevelsHttpResponse(List<SizeStockHttpItem> Items);

public record StockSyncHttpLine(Guid StoreId, Guid ProductId, Guid? SizeId, string Sku, int Quantity);
public record StockSyncHttpRequest(List<StockSyncHttpLine> Lines);
