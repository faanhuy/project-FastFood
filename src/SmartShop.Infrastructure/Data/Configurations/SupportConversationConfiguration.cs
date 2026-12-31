using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Metadata.Builders;
using SmartShop.Domain.Entities;

namespace SmartShop.Infrastructure.Data.Configurations;

public class SupportConversationConfiguration : IEntityTypeConfiguration<SupportConversation>
{
    public void Configure(EntityTypeBuilder<SupportConversation> builder)
    {
        builder.HasKey(c => c.Id);

        builder.Property(c => c.CustomerName).IsRequired().HasMaxLength(120);
        builder.Property(c => c.GuestToken).HasMaxLength(80);
        builder.Property(c => c.Status).IsRequired().HasMaxLength(20);
        builder.Property(c => c.AssignedStaffName).HasMaxLength(120);
        builder.Property(c => c.LastMessagePreview).HasMaxLength(500);

        builder.HasMany(c => c.Messages)
            .WithOne()
            .HasForeignKey(m => m.ConversationId)
            .OnDelete(DeleteBehavior.Cascade);

        builder.Navigation(c => c.Messages)
            .HasField("_messages")
            .UsePropertyAccessMode(PropertyAccessMode.PreferField);

        builder.HasIndex(c => c.Status);
        builder.HasIndex(c => c.AssignedStaffId);
        builder.HasIndex(c => c.LastMessageAt);
    }
}
