using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Metadata.Builders;
using SmartShop.Domain.Entities;

namespace SmartShop.Infrastructure.Persistence.Configurations;

public class PointTransactionConfiguration : IEntityTypeConfiguration<PointTransaction>
{
    public void Configure(EntityTypeBuilder<PointTransaction> builder)
    {
        builder.HasKey(e => e.Id);

        builder.Property(e => e.AccountId).IsRequired();
        builder.Property(e => e.Points).HasPrecision(18, 2).IsRequired();
        builder.Property(e => e.Type).HasConversion<int>().IsRequired();
        builder.Property(e => e.Note).HasMaxLength(500);
        builder.Property(e => e.SourceType).HasMaxLength(30);
        builder.Property(e => e.BalanceAfter).HasPrecision(18, 2);

        // Indexes
        builder.HasIndex(e => e.AccountId)
            .HasDatabaseName("IX_PointTransactions_AccountId");
        builder.HasIndex(e => new { e.AccountId, e.CreatedAt })
            .HasDatabaseName("IX_PointTransactions_Account_CreatedAt");
        builder.HasIndex(e => new { e.AccountId, e.OrderId, e.Type })
            .HasDatabaseName("IX_PointTransactions_Account_Order_Type");
        builder.HasIndex(e => new { e.SourceType, e.SourceId })
            .HasDatabaseName("IX_PointTransactions_Source");

        // Many:1 PointTransaction → LoyaltyAccount
        builder.HasOne(e => e.Account)
            .WithMany(a => a.Transactions)
            .HasForeignKey(e => e.AccountId)
            .OnDelete(DeleteBehavior.Cascade);
    }
}
