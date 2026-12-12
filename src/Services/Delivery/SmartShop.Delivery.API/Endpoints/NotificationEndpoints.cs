using System.Security.Claims;
using MediatR;
using SmartShop.Delivery.Application.Features.Notifications.Commands.MarkAllDriverNotificationsRead;
using SmartShop.Delivery.Application.Features.Notifications.Commands.MarkDriverNotificationRead;
using SmartShop.Delivery.Application.Features.Notifications.Queries.GetDriverNotifications;

namespace SmartShop.Delivery.API.Endpoints;

public static class NotificationEndpoints
{
    public static IEndpointRouteBuilder MapNotificationEndpoints(this IEndpointRouteBuilder app)
    {
        // Thông báo của chính user đang đăng nhập (tài xế); admin gọi cũng chỉ thấy của mình.
        app.MapGet("/api/deliveries/notifications",
                async (ClaimsPrincipal user, ISender sender, CancellationToken ct) =>
                    Results.Ok(await sender.Send(new GetDriverNotificationsQuery(user.GetUserId()), ct)))
            .RequireAuthorization("CourierOrAdmin");

        app.MapPost("/api/deliveries/notifications/read-all",
                async (ClaimsPrincipal user, ISender sender, CancellationToken ct) =>
                    Results.Ok(await sender.Send(
                        new MarkAllDriverNotificationsReadCommand(user.GetUserId()), ct)))
            .RequireAuthorization("CourierOrAdmin");

        app.MapPost("/api/deliveries/notifications/{id:guid}/read",
                async (Guid id, ClaimsPrincipal user, ISender sender, CancellationToken ct) =>
                    Results.Ok(await sender.Send(
                        new MarkDriverNotificationReadCommand(user.GetUserId(), id), ct)))
            .RequireAuthorization("CourierOrAdmin");

        return app;
    }
}
