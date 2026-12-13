using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Metadata.Builders;
using SmartShop.Domain.Entities;

namespace SmartShop.Infrastructure.Persistence.Configurations;

public class FeedbackConfiguration : IEntityTypeConfiguration<Feedback>
{
    public void Configure(EntityTypeBuilder<Feedback> builder)
    {
        builder.HasKey(x => x.Id);

        builder.Property(x => x.Subject).HasMaxLength(200);
        builder.Property(x => x.Message).HasMaxLength(2000).IsRequired();
        builder.Property(x => x.ContactEmail).HasMaxLength(200);
        builder.Property(x => x.ContactPhone).HasMaxLength(30);
        builder.Property(x => x.PageUrl).HasMaxLength(500);
        builder.Property(x => x.AdminNote).HasMaxLength(2000);

        builder.Property(x => x.Source).HasConversion<int>();
        builder.Property(x => x.Category).HasConversion<int>();
        builder.Property(x => x.Status).HasConversion<int>();

        builder.HasIndex(x => new { x.Source, x.Status, x.CreatedAt });
        builder.HasIndex(x => x.UserId);
    }
}
