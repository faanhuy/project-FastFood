using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Metadata.Builders;
using SmartShop.Delivery.Domain.Entities;

namespace SmartShop.Delivery.Infrastructure.Persistence.Configurations;

public class ShipmentEventConfiguration : IEntityTypeConfiguration<ShipmentEvent>
{
    public void Configure(EntityTypeBuilder<ShipmentEvent> builder)
    {
        builder.ToTable("shipment_events");

        builder.HasKey(x => x.Id);

        // enum ShipmentStatus lưu int (giống Shipment.Status)
        builder.Property(x => x.FromStatus)
            .HasConversion<int>()
            .IsRequired();
        builder.Property(x => x.ToStatus)
            .HasConversion<int>()
            .IsRequired();

        builder.Property(x => x.Actor).HasMaxLength(100).IsRequired();
        builder.Property(x => x.Note).HasMaxLength(500);

        // Timeline của một shipment luôn đọc theo thứ tự thời gian.
        builder.HasIndex(x => new { x.ShipmentId, x.OccurredAt });

        // Offline queue gửi lại cùng clientEventId → chỉ 1 event được ghi.
        // Filtered unique vì event cũ (admin/assign) không có ClientEventId.
        builder.HasIndex(x => x.ClientEventId)
            .IsUnique()
            .HasFilter("client_event_id IS NOT NULL");
    }
}
