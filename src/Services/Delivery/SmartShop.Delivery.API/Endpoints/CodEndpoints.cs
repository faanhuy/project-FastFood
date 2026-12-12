using System.Security.Claims;
using MediatR;
using SmartShop.Delivery.Application.Common.Metrics;
using SmartShop.Delivery.Application.Features.Cod.Commands.AggregateCodRemittances;
using SmartShop.Delivery.Application.Features.Cod.Commands.ConfirmCodRemittance;
using SmartShop.Delivery.Application.Features.Cod.Queries.GetCodRemittances;

namespace SmartShop.Delivery.API.Endpoints;

public static class CodEndpoints
{
    public static IEndpointRouteBuilder MapCodEndpoints(this IEndpointRouteBuilder app)
    {
        app.MapGet("/api/deliveries/cod/remittances",
                async (DateOnly? date, Guid? courierId, int? page, int? pageSize,
                       ISender sender, CancellationToken ct) =>
                    Results.Ok(await sender.Send(
                        new GetCodRemittancesQuery(date, courierId, page ?? 1, pageSize ?? 20), ct)))
            .RequireAuthorization("AdminOnly");

        // Chạy tay job tổng hợp (mặc định hôm qua) để demo/đối soát lại.
        app.MapPost("/api/deliveries/cod/remittances/aggregate",
                async (DateOnly? date, ISender sender, DeliveryMetrics metrics, CancellationToken ct) =>
                {
                    var target = date ?? DateOnly.FromDateTime(DateTime.UtcNow.AddDays(-1));
                    var changed = await sender.Send(new AggregateCodRemittancesCommand(target), ct);
                    metrics.CodRemittanceChanged(changed);
                    return Results.Ok(new { date = target, changed });
                })
            .RequireAuthorization("AdminOnly");

        // Admin xác nhận đã nhận tiền nộp; cho phép lệch để ghi nhận thực nhận.
        app.MapPost("/api/deliveries/cod/remittances/{id:guid}/confirm",
                async (Guid id, ConfirmCodRemittanceRequest request, ClaimsPrincipal user,
                       ISender sender, CancellationToken ct) =>
                    Results.Ok(await sender.Send(
                        new ConfirmCodRemittanceCommand(id, request.RemittedAmount, user.GetUserId()), ct)))
            .RequireAuthorization("AdminOnly");

        return app;
    }
}
