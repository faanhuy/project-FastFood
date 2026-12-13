using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Metadata.Builders;
using SmartShop.Domain.Entities;

namespace SmartShop.Infrastructure.Persistence.Configurations;

public class PopupBannerConfiguration : IEntityTypeConfiguration<PopupBanner>
{
    public void Configure(EntityTypeBuilder<PopupBanner> builder)
    {
        builder.HasKey(x => x.Id);

        builder.Property(x => x.Title).HasMaxLength(200).IsRequired();
        builder.Property(x => x.ImageUrl).HasMaxLength(500).IsRequired();
        builder.Property(x => x.TargetUrl).HasMaxLength(500);
        builder.Property(x => x.Frequency).HasConversion<int>();

        builder.HasIndex(x => new { x.IsActive, x.StartsAt, x.EndsAt });
    }
}
