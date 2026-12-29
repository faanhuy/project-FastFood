using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.DependencyInjection;
using Npgsql;
using SmartShop.Inventory.Application.Common.Interfaces;
using SmartShop.Inventory.Domain.Interfaces;
using SmartShop.Inventory.Infrastructure.Persistence;
using SmartShop.Inventory.Infrastructure.Repositories;
using SmartShop.Inventory.Infrastructure.Seeding;

namespace SmartShop.Inventory.Infrastructure;

public static class DependencyInjection
{
    public static IServiceCollection AddInventoryInfrastructure(
        this IServiceCollection services, IConfiguration configuration)
    {
        var connectionString = configuration.GetConnectionString("InventoryDb")
            ?? throw new InvalidOperationException("Missing connection string 'ConnectionStrings:InventoryDb'.");

        var csb = new Npgsql.NpgsqlConnectionStringBuilder(connectionString)
        {
            // Giới hạn pool size để không vượt quá 15 kết nối đồng thời của Supabase Free pooler.
            MaxPoolSize = 3
        };

        services.AddDbContext<InventoryDbContext>(options =>
            options.UseNpgsql(csb.ConnectionString, npgsql =>
                    npgsql.MigrationsHistoryTable("__EFMigrationsHistory_inventory"))
                .UseSnakeCaseNamingConvention());

        services.AddScoped<IInventoryItemRepository, InventoryItemRepository>();
        services.AddScoped<IStockReservationRepository, StockReservationRepository>();
        services.AddScoped<IProcessedIntegrationEventRepository, ProcessedIntegrationEventRepository>();
        services.AddScoped<IUnitOfWork, UnitOfWork>();
        services.AddScoped<InventorySeeder>();

        return services;
    }
}
