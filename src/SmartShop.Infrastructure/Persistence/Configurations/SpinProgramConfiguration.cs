using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Metadata.Builders;
using SmartShop.Domain.Entities;

namespace SmartShop.Infrastructure.Persistence.Configurations;

public class SpinProgramConfiguration : IEntityTypeConfiguration<SpinProgram>
{
    public void Configure(EntityTypeBuilder<SpinProgram> builder)
    {
        builder.HasKey(x => x.Id);
        builder.Property(x => x.Name).HasMaxLength(200).IsRequired();
        builder.Property(x => x.HeaderTitle).HasMaxLength(200).IsRequired();
        builder.Property(x => x.HeaderSubtitle).HasMaxLength(500);
        builder.Property(x => x.BannerImageUrl).HasMaxLength(500);
        builder.HasIndex(x => new { x.IsActive, x.StartAt, x.EndAt });

        builder.HasMany(x => x.Prizes)
            .WithOne(p => p.Program)
            .HasForeignKey(p => p.ProgramId)
            .OnDelete(DeleteBehavior.Cascade);

        builder.Navigation(x => x.Prizes)
            .HasField("_prizes")
            .UsePropertyAccessMode(PropertyAccessMode.Field);
    }
}

public class SpinPrizeConfiguration : IEntityTypeConfiguration<SpinPrize>
{
    public void Configure(EntityTypeBuilder<SpinPrize> builder)
    {
        builder.HasKey(x => x.Id);
        builder.Property(x => x.Label).HasMaxLength(200).IsRequired();
        builder.Property(x => x.ImageUrl).HasMaxLength(500);
        builder.Property(x => x.Color).HasMaxLength(50);
        builder.Property(x => x.PrizeType).HasConversion<int>().IsRequired();
        builder.Property(x => x.Points).HasPrecision(18, 2);
        builder.HasIndex(x => new { x.ProgramId, x.SortOrder });
    }
}

public class SpinTicketLotConfiguration : IEntityTypeConfiguration<SpinTicketLot>
{
    public void Configure(EntityTypeBuilder<SpinTicketLot> builder)
    {
        builder.HasKey(x => x.Id);
        builder.Property(x => x.SourceType).HasConversion<int>().IsRequired();

        // Truy vấn vé còn dùng: lọc theo user + chương trình, còn số lượng, hạn gần nhất.
        builder.HasIndex(x => new { x.UserId, x.ProgramId, x.ExpiresAt })
            .HasFilter("\"Remaining\" > 0");
        builder.Property(x => x.RowVersion).IsRowVersion();

        builder.HasOne<User>()
            .WithMany()
            .HasForeignKey(x => x.UserId)
            .OnDelete(DeleteBehavior.Restrict);
    }
}

public class SpinHistoryConfiguration : IEntityTypeConfiguration<SpinHistory>
{
    public void Configure(EntityTypeBuilder<SpinHistory> builder)
    {
        builder.HasKey(x => x.Id);
        builder.Property(x => x.PrizeSnapshot).IsRequired();
        builder.Property(x => x.ClientRequestId).HasMaxLength(100).IsRequired();

        // Retry mạng với cùng request id không được tạo lượt thứ hai.
        builder.HasIndex(x => new { x.UserId, x.ClientRequestId }).IsUnique();
        builder.HasIndex(x => new { x.UserId, x.CreatedAt });

        builder.HasOne<User>()
            .WithMany()
            .HasForeignKey(x => x.UserId)
            .OnDelete(DeleteBehavior.Restrict);
    }
}
