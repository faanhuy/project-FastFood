using FluentValidation;
using MediatR;
using Microsoft.Extensions.DependencyInjection;
using SmartShop.Application.Behaviours;
using SmartShop.Application.Common.Interfaces;
using SmartShop.Application.Common.Services;

namespace SmartShop.Application;

public static class DependencyInjection
{
    public static IServiceCollection AddApplication(this IServiceCollection services)
    {
        var assembly = typeof(DependencyInjection).Assembly;

        services.AddMediatR(cfg => cfg.RegisterServicesFromAssembly(assembly));
        services.AddValidatorsFromAssembly(assembly);
        services.AddTransient(typeof(IPipelineBehavior<,>), typeof(ValidationBehaviour<,>));
        // IStreamRequest không đi qua IPipelineBehavior nên cần behaviour riêng
        services.AddTransient(typeof(IStreamPipelineBehavior<,>), typeof(ValidationStreamBehaviour<,>));

        services.AddScoped<IStoreStockSyncEmitter, StoreStockSyncEmitter>();
        services.AddScoped<Features.Loyalty.Services.VoucherIssuanceService>();
        services.AddScoped<Features.Loyalty.Services.RewardFulfillmentService>();

        return services;
    }
}
