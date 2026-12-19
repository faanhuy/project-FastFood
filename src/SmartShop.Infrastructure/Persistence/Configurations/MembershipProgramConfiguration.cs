using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Metadata.Builders;
using SmartShop.Domain.Entities;

namespace SmartShop.Infrastructure.Persistence.Configurations;

public class MembershipProgramConfiguration : IEntityTypeConfiguration<MembershipProgram>
{
    public void Configure(EntityTypeBuilder<MembershipProgram> builder)
    {
        builder.HasKey(x => x.Id);
        builder.Property(x => x.Name).HasMaxLength(200).IsRequired();

        builder.HasMany(x => x.Tiers)
            .WithOne(t => t.Program)
            .HasForeignKey(t => t.ProgramId)
            .OnDelete(DeleteBehavior.Cascade);

        builder.Navigation(x => x.Tiers)
            .HasField("_tiers")
            .UsePropertyAccessMode(PropertyAccessMode.Field);
    }
}

public class MembershipTierConfiguration : IEntityTypeConfiguration<MembershipTier>
{
    public void Configure(EntityTypeBuilder<MembershipTier> builder)
    {
        builder.HasKey(x => x.Id);
        builder.Property(x => x.Name).HasMaxLength(200).IsRequired();
        builder.Property(x => x.MinSpend).HasPrecision(18, 2);
        builder.Property(x => x.Color).HasMaxLength(50);
        builder.Property(x => x.IconUrl).HasMaxLength(500);
        builder.Property(x => x.BenefitsJson);

        builder.HasIndex(x => new { x.ProgramId, x.Level }).IsUnique();
        // Không unique ở DB: admin có thể đổi mốc chi tiêu của hạng này sang giá trị
        // tạm trùng hạng khác trong cùng lần lưu; handler validate trùng trước khi lưu.
        builder.HasIndex(x => new { x.ProgramId, x.MinSpend });
    }
}

public class MembershipSpendEntryConfiguration : IEntityTypeConfiguration<MembershipSpendEntry>
{
    public void Configure(EntityTypeBuilder<MembershipSpendEntry> builder)
    {
        builder.HasKey(x => x.Id);
        builder.Property(x => x.Amount).HasPrecision(18, 2);
        builder.Property(x => x.Type).HasConversion<int>().IsRequired();

        // Event chạy lại (retry, đổi trạng thái nhiều lần) không ghi trùng.
        builder.HasIndex(x => new { x.OrderId, x.Type }).IsUnique();
        builder.HasIndex(x => new { x.UserId, x.CreatedAt });

        builder.HasOne<User>()
            .WithMany()
            .HasForeignKey(x => x.UserId)
            .OnDelete(DeleteBehavior.Restrict);

        builder.HasOne<Order>()
            .WithMany()
            .HasForeignKey(x => x.OrderId)
            .OnDelete(DeleteBehavior.Restrict);
    }
}
