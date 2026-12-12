using System.Security.Claims;
using MediatR;
using SmartShop.Delivery.Application.Common.Metrics;
using SmartShop.Delivery.Application.Features.Shipments.Commands.AssignShipment;
using SmartShop.Delivery.Application.Features.Shipments.Commands.AutoAssignOverdueShipments;
using SmartShop.Delivery.Application.Features.Shipments.Commands.BulkAssignShipments;
using SmartShop.Delivery.Application.Features.Shipments.Commands.ClaimShipment;
using SmartShop.Delivery.Application.Features.Shipments.Commands.UpdateShipmentStatus;
using SmartShop.Delivery.Application.Features.Shipments.Queries.GetAvailableShipments;
using SmartShop.Delivery.Application.Features.Shipments.Queries.GetDispatchSummary;
using SmartShop.Delivery.Application.Features.Shipments.Queries.GetMyShipmentById;
using SmartShop.Delivery.Application.Features.Shipments.Queries.GetMyShipmentTracking;
using SmartShop.Delivery.Application.Features.Shipments.Queries.GetMyShipments;
using SmartShop.Delivery.Application.Features.Shipments.Queries.GetShipmentByOrder;
using SmartShop.Delivery.Application.Features.Shipments.Queries.GetShipments;

namespace SmartShop.Delivery.API.Endpoints;

public static class ShipmentEndpoints
{
    public static IEndpointRouteBuilder MapShipmentEndpoints(this IEndpointRouteBuilder app)
    {
        // ── Admin: tra cứu theo order (không lộ PII người nhận cho user thường) ──
        app.MapGet("/api/deliveries/order/{orderId:guid}",
                async (Guid orderId, ISender sender, CancellationToken ct) =>
                    Results.Ok(await sender.Send(new GetShipmentByOrderQuery(orderId), ct)))
            .RequireAuthorization("AdminOnly");

        // ── Admin: điều phối ────────────────────────────────────────────────
        app.MapGet("/api/deliveries",
                async (string? status, Guid? storeId, DateOnly? date, bool? unassigned, bool? stale,
                       int? page, int? pageSize, IConfiguration configuration,
                       ISender sender, CancellationToken ct) =>
                {
                    var sla = configuration.GetValue("Delivery:Dispatch:SlaMinutes", 30);
                    var ratio = configuration.GetValue("Delivery:Dispatch:NearDeadlineRatio", 0.8);
                    var near = Math.Max(1, (int)Math.Round(sla * ratio));

                    return Results.Ok(await sender.Send(
                        new GetShipmentsQuery(
                            status, storeId, date, unassigned, page ?? 1, pageSize ?? 20,
                            stale == true, sla, near), ct));
                })
            .RequireAuthorization("AdminOnly");

        // Banner điều phối: đếm đơn chưa gán / gần hạn / quá hạn, poll định kỳ ở admin.
        app.MapGet("/api/deliveries/dispatch-summary",
                async (Guid? storeId, IConfiguration configuration,
                       ISender sender, CancellationToken ct) =>
                {
                    var sla = configuration.GetValue("Delivery:Dispatch:SlaMinutes", 30);
                    var ratio = configuration.GetValue("Delivery:Dispatch:NearDeadlineRatio", 0.8);
                    var near = Math.Max(1, (int)Math.Round(sla * ratio));

                    return Results.Ok(await sender.Send(
                        new GetDispatchSummaryQuery(storeId, sla, near), ct));
                })
            .RequireAuthorization("AdminOnly");

        app.MapPost("/api/deliveries/assign-bulk",
                async (BulkAssignShipmentsCommand command, ISender sender, CancellationToken ct) =>
                    Results.Ok(await sender.Send(command, ct)))
            .RequireAuthorization("AdminOnly");

        // Chạy tay auto-assign (job nền dùng cùng command). Hữu ích để demo/kiểm thử mà không chờ vòng lặp.
        app.MapPost("/api/deliveries/auto-assign",
                async (IConfiguration configuration, ISender sender, CancellationToken ct) =>
                {
                    var sla = configuration.GetValue("Delivery:Dispatch:SlaMinutes", 30);
                    var max = configuration.GetValue("Delivery:Dispatch:MaxActiveShipmentsPerCourier", 5);

                    return Results.Ok(await sender.Send(
                        new AutoAssignOverdueShipmentsCommand(sla, max), ct));
                })
            .RequireAuthorization("AdminOnly");

        app.MapPost("/api/deliveries/{id:guid}/assign",
                async (Guid id, AssignShipmentRequest request, ISender sender, CancellationToken ct) =>
                    Results.Ok(await sender.Send(new AssignShipmentCommand(id, request.CourierId), ct)))
            .RequireAuthorization("AdminOnly");

        // ── Courier: chợ đơn ────────────────────────────────────────────────
        // Chỉ đơn còn hạn; đơn quá hạn do admin/khách xử lý.
        app.MapGet("/api/deliveries/available",
                async (int? page, int? pageSize, IConfiguration configuration,
                       ClaimsPrincipal user, ISender sender, CancellationToken ct) =>
                {
                    var sla = configuration.GetValue("Delivery:Dispatch:SlaMinutes", 30);
                    return Results.Ok(await sender.Send(
                        new GetAvailableShipmentsQuery(
                            user.GetUserId(), sla, page ?? 1, pageSize ?? 20), ct));
                })
            .RequireAuthorization("CourierOnly");

        app.MapPost("/api/deliveries/{id:guid}/claim",
                async (Guid id, IConfiguration configuration,
                       ClaimsPrincipal user, ISender sender, CancellationToken ct) =>
                {
                    var sla = configuration.GetValue("Delivery:Dispatch:SlaMinutes", 30);
                    return Results.Ok(await sender.Send(
                        new ClaimShipmentCommand(user.GetUserId(), id, sla), ct));
                })
            .RequireAuthorization("CourierOnly");

        // ── Courier: đơn của tôi ────────────────────────────────────────────
        // Luôn đặt trước route {id:guid} để "my" không bị hiểu là id.
        app.MapGet("/api/deliveries/my",
                async (string? status, bool? active, int? page, int? pageSize,
                       ClaimsPrincipal user, ISender sender, CancellationToken ct) =>
                    Results.Ok(await sender.Send(
                        new GetMyShipmentsQuery(user.GetUserId(), status, active, page ?? 1, pageSize ?? 20), ct)))
            .RequireAuthorization("CourierOnly");

        // Khách tra cứu vận đơn của đơn mình: kiểm tra chủ đơn trong handler.
        app.MapGet("/api/deliveries/my/order/{orderId:guid}",
                async (Guid orderId, ClaimsPrincipal user, ISender sender, CancellationToken ct) =>
                    Results.Ok(await sender.Send(
                        new GetMyShipmentTrackingQuery(orderId, user.GetUserId()), ct)))
            .RequireAuthorization();

        app.MapGet("/api/deliveries/my/{id:guid}",
                async (Guid id, ClaimsPrincipal user, ISender sender, CancellationToken ct) =>
                    Results.Ok(await sender.Send(new GetMyShipmentByIdQuery(user.GetUserId(), id), ct)))
            .RequireAuthorization("CourierOnly");

        // Courier đổi trạng thái đơn mình giao; admin cũng được (hỗ trợ điều phối).
        app.MapPatch("/api/deliveries/{id:guid}/status",
                async (Guid id, UpdateShipmentStatusRequest request, ClaimsPrincipal user,
                       ISender sender, DeliveryMetrics metrics, CancellationToken ct) =>
                {
                    var dto = await sender.Send(new UpdateShipmentStatusCommand(
                        id, user.GetUserId(), user.IsInRole("Admin"), request.Status, request.Note,
                        request.ProofImageUrl, request.CodCollected, request.Latitude, request.Longitude,
                        request.ClientEventId), ct);
                    metrics.StatusUpdateRequested(request.Status.ToString());
                    return Results.Ok(dto);
                })
            .RequireAuthorization("CourierOrAdmin");

        return app;
    }
}
