using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Metadata.Builders;
using SmartShop.Delivery.Domain.Entities;

namespace SmartShop.Delivery.Infrastructure.Persistence.Configurations;

public class CodRemittanceConfiguration : IEntityTypeConfiguration<CodRemittance>
{
    public void Configure(EntityTypeBuilder<CodRemittance> builder)
    {
        builder.ToTable("cod_remittances");

        builder.HasKey(x => x.Id);

        builder.Property(x => x.Date).IsRequired();
        builder.Property(x => x.ExpectedAmount).HasPrecision(18, 2).IsRequired();
        builder.Property(x => x.RemittedAmount).HasPrecision(18, 2).IsRequired();
        builder.Property(x => x.Status).HasConversion<int>().IsRequired();

        // Mỗi tài xế chỉ có 1 bản ghi đối soát/ngày; job chạy lại phải update chứ không insert trùng.
        builder.HasIndex(x => new { x.CourierId, x.Date }).IsUnique();
        builder.HasIndex(x => x.Date);
    }
}
