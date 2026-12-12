using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Metadata.Builders;
using SmartShop.Delivery.Domain.Entities;

namespace SmartShop.Delivery.Infrastructure.Persistence.Configurations;

public class DriverNotificationConfiguration : IEntityTypeConfiguration<DriverNotification>
{
    public void Configure(EntityTypeBuilder<DriverNotification> builder)
    {
        builder.ToTable("driver_notifications");

        builder.HasKey(x => x.Id);

        builder.Property(x => x.TitleKey).HasMaxLength(200).IsRequired();
        builder.Property(x => x.MessageKey).HasMaxLength(200).IsRequired();
        builder.Property(x => x.ParamsJson).HasMaxLength(2000);

        // Chuông + trang thông báo luôn lọc theo user, đếm chưa đọc và sắp mới nhất.
        builder.HasIndex(x => new { x.UserId, x.IsRead, x.CreatedAt });
        builder.HasIndex(x => x.ShipmentId);
    }
}
