using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Design;

namespace SmartShop.Notification.Infrastructure.Persistence;

/// <summary>Chỉ dùng bởi dotnet-ef lúc design-time để tạo migration PostgreSQL.</summary>
public class NotificationDbContextFactory : IDesignTimeDbContextFactory<NotificationDbContext>
{
    public NotificationDbContext CreateDbContext(string[] args)
    {
        var options = new DbContextOptionsBuilder<NotificationDbContext>()
            .UseNpgsql(
                "Host=localhost;Database=smartshop_notification_design;Username=postgres;Password=postgres",
                b => b.MigrationsAssembly(typeof(NotificationDbContext).Assembly.FullName))
            .Options;

        return new NotificationDbContext(options);
    }
}
