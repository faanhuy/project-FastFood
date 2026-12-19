using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Metadata.Builders;
using SmartShop.Domain.Entities;

namespace SmartShop.Infrastructure.Persistence.Configurations;

public class VoucherTemplateConfiguration : IEntityTypeConfiguration<VoucherTemplate>
{
    public void Configure(EntityTypeBuilder<VoucherTemplate> builder)
    {
        builder.HasKey(x => x.Id);
        builder.Property(x => x.Name).HasMaxLength(200).IsRequired();
        builder.Property(x => x.Description).HasMaxLength(1000);
        builder.Property(x => x.DiscountType).HasConversion<int>().IsRequired();
        builder.Property(x => x.DiscountValue).HasPrecision(18, 2);
        builder.Property(x => x.MaxDiscount).HasPrecision(18, 2);
        builder.Property(x => x.MinOrderValue).HasPrecision(18, 2);
        builder.HasIndex(x => x.IsActive);
    }
}

public class UserVoucherConfiguration : IEntityTypeConfiguration<UserVoucher>
{
    public void Configure(EntityTypeBuilder<UserVoucher> builder)
    {
        builder.HasKey(x => x.Id);
        builder.Property(x => x.SourceType).HasConversion<int>().IsRequired();
        builder.Property(x => x.Status).HasConversion<int>().IsRequired();

        // Mỗi Coupon cá nhân chỉ tương ứng một ví voucher.
        builder.HasIndex(x => x.CouponId).IsUnique();
        builder.HasIndex(x => new { x.UserId, x.Status, x.ExpiresAt });
        builder.Property(x => x.RowVersion).IsRowVersion();

        builder.HasOne(x => x.Coupon)
            .WithMany()
            .HasForeignKey(x => x.CouponId)
            .OnDelete(DeleteBehavior.Cascade);

        builder.HasOne<User>()
            .WithMany()
            .HasForeignKey(x => x.UserId)
            .OnDelete(DeleteBehavior.Restrict);
    }
}
