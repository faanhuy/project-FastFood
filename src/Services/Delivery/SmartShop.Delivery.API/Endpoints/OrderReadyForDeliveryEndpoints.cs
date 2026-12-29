using System.Security.Cryptography;
using System.Text;
using System.Text.Json;
using Microsoft.AspNetCore.Builder;
using Microsoft.AspNetCore.Http;
using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.Logging;
using SmartShop.Contracts.Events;
using SmartShop.Delivery.Application.IntegrationEvents;

namespace SmartShop.Delivery.API.Endpoints;

/// <summary>
/// Endpoint nội bộ để Core gọi trực tiếp khi Kafka tắt (cloud free).
/// Nhận OrderReadyForDelivery event và tạo shipment (idempotent).
/// </summary>
public static class OrderReadyForDeliveryEndpoints
{
    public static IEndpointRouteBuilder MapOrderReadyForDeliveryEndpoints(this IEndpointRouteBuilder app)
    {
        var group = app.MapGroup("/api/internal/shipments")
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
                catch (InvalidIntegrationEventException ex)
                {
                    return Results.BadRequest(new { message = ex.Message });
                }
                catch (Exception ex)
                {
                    ctx.HttpContext.RequestServices
                        .GetRequiredService<ILoggerFactory>()
                        .CreateLogger("OrderReadyForDeliveryEndpoints")
                        .LogError(ex, "Unhandled error in order-ready endpoint {Endpoint}",
                            ctx.HttpContext.Request.Path);
                    return Results.StatusCode(StatusCodes.Status500InternalServerError);
                }
            });

        group.MapPost("/ready", async (
            OrderReadyForDeliveryIntegrationEvent request,
            OrderReadyForDeliveryEventHandler handler,
            CancellationToken ct) =>
        {
            // Handler expects payload JSON; serialize to reuse existing validation/idempotency logic.
            var payload = JsonSerializer.Serialize(request);
            await handler.HandleAsync(EventTopics.OrderReadyForDelivery, payload, ct);
            return Results.Ok(new { success = true });
        });

        return app;
    }
}
