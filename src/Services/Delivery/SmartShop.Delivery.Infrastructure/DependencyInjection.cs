using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.DependencyInjection;
using Npgsql;
using SmartShop.Delivery.Application.Common.Interfaces;
using SmartShop.Delivery.Domain.Interfaces;
using SmartShop.Delivery.Infrastructure.Persistence;
using SmartShop.Delivery.Infrastructure.Repositories;
using SmartShop.Delivery.Infrastructure.Services;

namespace SmartShop.Delivery.Infrastructure;

public static class DependencyInjection
{
    public static IServiceCollection AddDeliveryInfrastructure(
        this IServiceCollection services, IConfiguration configuration)
    {
        var connectionString = configuration.GetConnectionString("DeliveryDb")
            ?? throw new InvalidOperationException("Missing connection string 'ConnectionStrings:DeliveryDb'.");

        var csb = new Npgsql.NpgsqlConnectionStringBuilder(connectionString)
        {
            // Giới hạn pool size để không vượt quá 15 kết nối đồng thời của Supabase Free pooler.
            MaxPoolSize = 3
        };

        services.AddDbContext<DeliveryDbContext>(options =>
            options.UseNpgsql(csb.ConnectionString, npgsql =>
                    npgsql.MigrationsHistoryTable("__EFMigrationsHistory_delivery"))
                .UseSnakeCaseNamingConvention());

        services.AddScoped<IUnitOfWork, UnitOfWork>();
        services.AddScoped<IShipmentRepository, ShipmentRepository>();
        services.AddScoped<ICourierRepository, CourierRepository>();
        services.AddScoped<ICodRemittanceRepository, CodRemittanceRepository>();
        services.AddScoped<IInboxMessageRepository, InboxMessageRepository>();
        services.AddScoped<IShipmentEventRepository, ShipmentEventRepository>();
        services.AddScoped<IOutboxRepository, OutboxRepository>();
        services.AddScoped<IDriverNotificationRepository, DriverNotificationRepository>();

        // HTTP fallback sync trạng thái shipment về Core khi Kafka tắt.
        var coreApiUrl = configuration["Internal:CoreApiUrl"];
        services.AddHttpClient("Core", client =>
        {
            if (!string.IsNullOrWhiteSpace(coreApiUrl))
                client.BaseAddress = new Uri(coreApiUrl.TrimEnd('/') + "/");
            var timeoutSeconds = int.TryParse(configuration["Internal:TimeoutSeconds"], out var s) ? s : 60;
            client.Timeout = TimeSpan.FromSeconds(Math.Max(1, timeoutSeconds));
        });
        if (string.IsNullOrWhiteSpace(configuration["Kafka:BootstrapServers"]))
            services.AddScoped<ICoreShipmentStatusSyncService, CoreShipmentStatusSyncService>();
        else
            services.AddScoped<ICoreShipmentStatusSyncService, NoOpCoreShipmentStatusSyncService>();

        return services;
    }
}
