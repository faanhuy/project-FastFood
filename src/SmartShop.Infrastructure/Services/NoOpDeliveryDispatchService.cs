using SmartShop.Application.Common.Interfaces;

namespace SmartShop.Infrastructure.Services;

public sealed class NoOpDeliveryDispatchService : IDeliveryDispatchService
{
    public Task DispatchOrderAsync(DeliveryDispatchRequest request, CancellationToken ct = default) =>
        Task.CompletedTask;
}
