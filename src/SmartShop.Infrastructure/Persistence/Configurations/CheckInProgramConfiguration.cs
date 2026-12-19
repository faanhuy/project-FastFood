using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Metadata.Builders;
using SmartShop.Domain.Entities;

namespace SmartShop.Infrastructure.Persistence.Configurations;

public class CheckInProgramConfiguration : IEntityTypeConfiguration<CheckInProgram>
{
    public void Configure(EntityTypeBuilder<CheckInProgram> builder)
    {
        builder.HasKey(x => x.Id);
        builder.Property(x => x.Name).HasMaxLength(200).IsRequired();
        builder.Property(x => x.Description).HasMaxLength(1000);
        builder.Property(x => x.MissPolicy).HasConversion<int>().IsRequired();
        builder.HasIndex(x => new { x.IsActive, x.StartAt, x.EndAt });

        builder.HasMany(x => x.Rewards)
            .WithOne(r => r.Program)
            .HasForeignKey(r => r.ProgramId)
            .OnDelete(DeleteBehavior.Cascade);

        builder.Navigation(x => x.Rewards)
            .HasField("_rewards")
            .UsePropertyAccessMode(PropertyAccessMode.Field);
    }
}

public class CheckInDayRewardConfiguration : IEntityTypeConfiguration<CheckInDayReward>
{
    public void Configure(EntityTypeBuilder<CheckInDayReward> builder)
    {
        builder.HasKey(x => x.Id);
        builder.Property(x => x.Label).HasMaxLength(200).IsRequired();
        builder.Property(x => x.ImageUrl).HasMaxLength(500);
        builder.Property(x => x.RewardType).HasConversion<int>().IsRequired();
        builder.Property(x => x.Points).HasPrecision(18, 2);
        builder.HasIndex(x => new { x.ProgramId, x.DayIndex }).IsUnique();
    }
}

public class DailyCheckInConfiguration : IEntityTypeConfiguration<DailyCheckIn>
{
    public void Configure(EntityTypeBuilder<DailyCheckIn> builder)
    {
        builder.HasKey(x => x.Id);
        builder.Property(x => x.RewardSnapshot).IsRequired();

        // Một user chỉ điểm danh một lần/ngày/chương trình.
        builder.HasIndex(x => new { x.UserId, x.ProgramId, x.CheckInDate }).IsUnique();
        builder.HasIndex(x => new { x.UserId, x.CheckInDate });

        builder.HasOne<User>()
            .WithMany()
            .HasForeignKey(x => x.UserId)
            .OnDelete(DeleteBehavior.Restrict);

        builder.HasOne<CheckInProgram>()
            .WithMany()
            .HasForeignKey(x => x.ProgramId)
            .OnDelete(DeleteBehavior.Restrict);
    }
}
