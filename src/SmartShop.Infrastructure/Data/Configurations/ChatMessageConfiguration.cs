using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Metadata.Builders;
using SmartShop.Domain.Entities;

namespace SmartShop.Infrastructure.Data.Configurations;

public class ChatMessageConfiguration : IEntityTypeConfiguration<ChatMessage>
{
    public void Configure(EntityTypeBuilder<ChatMessage> builder)
    {
        builder.HasKey(m => m.Id);

        // Id được entity tự sinh. Nếu để mặc định, EF coi tin nhắn mới tìm thấy qua
        // navigation (đã có key) là dòng sẵn có rồi chạy UPDATE, gây lỗi concurrency.
        builder.Property(m => m.Id).ValueGeneratedNever();

        builder.Property(m => m.Role)
            .IsRequired()
            .HasMaxLength(20);

        builder.Property(m => m.Content)
            .IsRequired()
            .HasMaxLength(4000);

        builder.Property(m => m.ChatSessionId)
            .IsRequired();

        builder.HasIndex(m => m.ChatSessionId);
    }
}
