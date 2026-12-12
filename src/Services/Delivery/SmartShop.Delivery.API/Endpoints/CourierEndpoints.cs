using MediatR;
using SmartShop.Delivery.Application.Features.Couriers.Commands.CreateCourier;
using SmartShop.Delivery.Application.Features.Couriers.Commands.UpdateCourierStores;
using SmartShop.Delivery.Application.Features.Couriers.Queries.GetCouriers;

namespace SmartShop.Delivery.API.Endpoints;

public static class CourierEndpoints
{
    public static IEndpointRouteBuilder MapCourierEndpoints(this IEndpointRouteBuilder app)
    {
        app.MapPost("/api/deliveries/couriers",
                async (CreateCourierCommand command, ISender sender, CancellationToken ct) =>
                    Results.Ok(await sender.Send(command, ct)))
            .RequireAuthorization("AdminOnly");

        app.MapGet("/api/deliveries/couriers",
                async (Guid? storeId, ISender sender, CancellationToken ct) =>
                    Results.Ok(await sender.Send(new GetCouriersQuery(storeId), ct)))
            .RequireAuthorization("AdminOnly");

        app.MapPut("/api/deliveries/couriers/{id:guid}/stores",
                async (Guid id, UpdateCourierStoresRequest request, ISender sender, CancellationToken ct) =>
                    Results.Ok(await sender.Send(new UpdateCourierStoresCommand(id, request.StoreIds), ct)))
            .RequireAuthorization("AdminOnly");

        return app;
    }
}
