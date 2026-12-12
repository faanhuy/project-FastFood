using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Metadata.Builders;
using SmartShop.Delivery.Domain.Entities;

namespace SmartShop.Delivery.Infrastructure.Persistence.Configurations;

public class CourierStoreConfiguration : IEntityTypeConfiguration<CourierStore>
{
    public void Configure(EntityTypeBuilder<CourierStore> builder)
    {
        builder.ToTable("courier_stores");

        builder.HasKey(x => new { x.CourierId, x.StoreId });

        // Tra tài xế theo chi nhánh khi điều phối/gán đơn.
        builder.HasIndex(x => x.StoreId);
    }
}
