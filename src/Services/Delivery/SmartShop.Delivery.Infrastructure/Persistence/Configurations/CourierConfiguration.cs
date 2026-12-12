using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Metadata.Builders;
using SmartShop.Delivery.Domain.Entities;

namespace SmartShop.Delivery.Infrastructure.Persistence.Configurations;

public class CourierConfiguration : IEntityTypeConfiguration<Courier>
{
    public void Configure(EntityTypeBuilder<Courier> builder)
    {
        builder.ToTable("couriers");

        builder.HasKey(x => x.Id);

        builder.Property(x => x.Name).HasMaxLength(200).IsRequired();
        builder.Property(x => x.Phone).HasMaxLength(20).IsRequired();
        builder.Property(x => x.Vehicle).HasMaxLength(100);

        // Mỗi user chỉ có một hồ sơ tài xế.
        builder.HasIndex(x => x.UserId).IsUnique();

        // Chi nhánh là bảng nối riêng (n-n) → collection không map thành cột trên couriers.
        builder.HasMany(x => x.Stores)
            .WithOne()
            .HasForeignKey(s => s.CourierId)
            .OnDelete(DeleteBehavior.Cascade);

        builder.Navigation(x => x.Stores).UsePropertyAccessMode(PropertyAccessMode.Field);
    }
}
