using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Design;

namespace SmartShop.Infrastructure.Data;

/// <summary>
/// Chỉ dùng bởi dotnet-ef lúc design-time để tạo migration PostgreSQL;
/// không kết nối DB thật và không chạy Program.cs của WebAPI.
/// </summary>
public class ApplicationDbContextFactory : IDesignTimeDbContextFactory<ApplicationDbContext>
{
    public ApplicationDbContext CreateDbContext(string[] args)
    {
        var options = new DbContextOptionsBuilder<ApplicationDbContext>()
            .UseNpgsql(
                "Host=localhost;Database=smartshop_design;Username=postgres;Password=postgres",
                b => b.MigrationsAssembly(typeof(ApplicationDbContext).Assembly.FullName))
            .Options;

        return new ApplicationDbContext(options);
    }
}
