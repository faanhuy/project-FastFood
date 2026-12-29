using System.Security.Cryptography;
using System.Text;
using MediatR;
using Microsoft.AspNetCore.Builder;
using Microsoft.AspNetCore.Http;
using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.Logging;
using SmartShop.Notification.Application.Common.Interfaces;
using SmartShop.Notification.Application.Features.Notifications.Commands.RecordNotification;

namespace SmartShop.Notification.API.Endpoints;

/// <summary>
/// Endpoint nội bộ để Core gọi trực tiếp khi Kafka tắt (cloud free).
/// Core gửi thông báo đơn hàng → Notification Service ghi NotificationRecord + gửi email/realtime.
/// </summary>
public static class OrderNotifyEndpoints
{
    public static IEndpointRouteBuilder MapOrderNotifyEndpoints(this IEndpointRouteBuilder app)
    {
        var group = app.MapGroup("/api/internal/notify")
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
                catch (Exception ex)
                {
                    ctx.HttpContext.RequestServices
                        .GetRequiredService<ILoggerFactory>()
                        .CreateLogger("OrderNotifyEndpoints")
                        .LogError(ex, "Unhandled error in order notify endpoint {Endpoint}",
                            ctx.HttpContext.Request.Path);
                    return Results.StatusCode(StatusCodes.Status500InternalServerError);
                }
            });

        group.MapPost("", async (
            OrderNotifyHttpRequest request, ISender sender, CancellationToken ct) =>
        {
            await sender.Send(new RecordNotificationCommand(
                UserId: request.UserId,
                EventType: request.EventType,
                TitleKey: request.TitleKey,
                MessageKey: request.MessageKey,
                ParamsJson: request.ParamsJson,
                SourceOrderId: request.OrderId,
                UserEmail: request.UserEmail,
                UserName: request.UserName,
                Amount: request.Amount,
                PaymentMethod: request.PaymentMethod,
                Reason: request.Reason,
                OrderNumber: request.OrderNumber,
                Items: request.Items), ct);

            return Results.Ok(new { success = true });
        });

        return app;
    }
}

public record OrderNotifyHttpRequest(
    Guid UserId,
    string EventType,
    string TitleKey,
    string MessageKey,
    string? ParamsJson,
    Guid? OrderId,
    string? UserEmail = null,
    string? UserName = null,
    decimal? Amount = null,
    string? PaymentMethod = null,
    string? Reason = null,
    string? OrderNumber = null,
    List<NotificationOrderItemInfo>? Items = null);
