using Microsoft.EntityFrameworkCore;
using SmartShop.Delivery.Domain.Common;
using SmartShop.Delivery.Domain.Entities;

namespace SmartShop.Delivery.Infrastructure.Persistence;

public class DeliveryDbContext(DbContextOptions<DeliveryDbContext> options) : DbContext(options)
{
    public DbSet<Shipment> Shipments => Set<Shipment>();
    public DbSet<Courier> Couriers => Set<Courier>();
public DbSet<CourierStore> CourierStores => Set<CourierStore>();
    public DbSet<CodRemittance> CodRemittances => Set<CodRemittance>();
    public DbSet<InboxMessage> InboxMessages => Set<InboxMessage>();
    public DbSet<ShipmentEvent> ShipmentEvents => Set<ShipmentEvent>();
    public DbSet<OutboxMessage> OutboxMessages => Set<OutboxMessage>();
    public DbSet<DriverNotification> DriverNotifications => Set<DriverNotification>();

    public override async Task<int> SaveChangesAsync(CancellationToken cancellationToken = default)
    {
        // UTC bắt buộc: Npgsql chỉ ghi DateTime Kind=Utc vào timestamptz (khác Core lưu giờ VN)
        var now = DateTime.UtcNow;

        foreach (var entry in ChangeTracker.Entries<BaseAuditableEntity>())
        {
            if (entry.State == EntityState.Added)
            {
                entry.Entity.CreatedAt = now;
                entry.Entity.UpdatedAt = now;
            }
            else if (entry.State == EntityState.Modified)
            {
                entry.Entity.UpdatedAt = now;
            }
        }

        return await base.SaveChangesAsync(cancellationToken);
    }

    protected override void OnModelCreating(ModelBuilder modelBuilder)
    {
        base.OnModelCreating(modelBuilder);

        // Schema riêng để tránh trùng tên bảng khi dùng chung DB với Core, Inventory, Notification.
        // Dùng chung schema public (migration hiện có không gắn schema).
        // Tách history table theo service trong DI để tránh xung đột __EFMigrationsHistory.

        // Tự nhận mọi IEntityTypeConfiguration<T> trong assembly này
        modelBuilder.ApplyConfigurationsFromAssembly(typeof(DeliveryDbContext).Assembly);
    }
}
