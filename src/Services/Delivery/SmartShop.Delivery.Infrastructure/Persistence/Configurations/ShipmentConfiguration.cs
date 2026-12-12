using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Metadata.Builders;
using SmartShop.Delivery.Domain.Entities;

namespace SmartShop.Delivery.Infrastructure.Persistence.Configurations;

public class ShipmentConfiguration : IEntityTypeConfiguration<Shipment>
{
    public void Configure(EntityTypeBuilder<Shipment> builder)
    {
        builder.ToTable("shipments");

        builder.HasKey(x => x.Id);

        // enum ShipmentStatus lưu int (giá trị tường minh bắt đầu từ 1)
        builder.Property(x => x.Status)
            .HasConversion<int>()
            .IsRequired();

        // optimistic concurrency: Version tăng mỗi lần đổi trạng thái
        builder.Property(x => x.Version).IsConcurrencyToken();

        builder.Property(x => x.CodExpected).HasPrecision(18, 2);
        builder.Property(x => x.CodCollected).HasPrecision(18, 2);

        builder.Property(x => x.Code).HasMaxLength(50).IsRequired();
        builder.Property(x => x.RecipientName).HasMaxLength(200).IsRequired();
        builder.Property(x => x.RecipientPhone).HasMaxLength(20).IsRequired();
        builder.Property(x => x.AddressLine).HasMaxLength(500).IsRequired();
        builder.Property(x => x.WardName).HasMaxLength(200);
        builder.Property(x => x.ProvinceName).HasMaxLength(200);
        builder.Property(x => x.FailureReason).HasMaxLength(500);
        builder.Property(x => x.ProofImageUrl).HasMaxLength(1000);

        // Một đơn chỉ có một shipment; index này cũng phục vụ truy vấn theo OrderId.
        builder.HasIndex(x => x.OrderId).IsUnique();

        // Phục vụ bảng điều phối (lọc theo store/status) và app tài xế (đơn của tôi theo status).
        builder.HasIndex(x => new { x.Status, x.StoreId });
        builder.HasIndex(x => new { x.CourierId, x.Status });

        // Khách tra cứu vận đơn của chính mình.
        builder.HasIndex(x => x.CustomerUserId);

        // Mã hiển thị cho khách — không được trùng.
        builder.HasIndex(x => x.Code).IsUnique();
    }
}
