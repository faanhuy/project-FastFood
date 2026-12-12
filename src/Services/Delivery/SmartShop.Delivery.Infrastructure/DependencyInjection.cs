using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.DependencyInjection;
using SmartShop.Delivery.Application.Common.Interfaces;
using SmartShop.Delivery.Domain.Interfaces;
using SmartShop.Delivery.Infrastructure.Persistence;
using SmartShop.Delivery.Infrastructure.Repositories;

namespace SmartShop.Delivery.Infrastructure;

public static class DependencyInjection
{
    public static IServiceCollection AddDeliveryInfrastructure(
        this IServiceCollection services, IConfiguration configuration)
    {
        var connectionString = configuration.GetConnectionString("DeliveryDb")
            ?? throw new InvalidOperationException("Missing connection string 'ConnectionStrings:DeliveryDb'.");

        services.AddDbContext<DeliveryDbContext>(options =>
            options.UseNpgsql(connectionString).UseSnakeCaseNamingConvention());

        services.AddScoped<IUnitOfWork, UnitOfWork>();
        services.AddScoped<IShipmentRepository, ShipmentRepository>();
        services.AddScoped<ICourierRepository, CourierRepository>();
        services.AddScoped<ICodRemittanceRepository, CodRemittanceRepository>();
        services.AddScoped<IInboxMessageRepository, InboxMessageRepository>();
        services.AddScoped<IShipmentEventRepository, ShipmentEventRepository>();
        services.AddScoped<IOutboxRepository, OutboxRepository>();
        services.AddScoped<IDriverNotificationRepository, DriverNotificationRepository>();

        return services;
    }
}
