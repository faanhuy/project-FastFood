using Microsoft.EntityFrameworkCore;
using SmartShop.Application.Common.Interfaces;
using SmartShop.Domain.Common;
using SmartShop.Domain.Entities;
using SmartShop.Infrastructure.Persistence.Configurations;

namespace SmartShop.Infrastructure.Data;

public class ApplicationDbContext : DbContext
{
    private readonly ICurrentUserService? _currentUserService;

    public ApplicationDbContext(
        DbContextOptions<ApplicationDbContext> options,
        ICurrentUserService? currentUserService = null) : base(options)
    {
        _currentUserService = currentUserService;
    }

    public DbSet<User> Users { get; set; }
    public DbSet<Category> Categories { get; set; }
    public DbSet<Product> Products { get; set; }
    public DbSet<ProductImage> ProductImages { get; set; }
    public DbSet<Order> Orders { get; set; }
    public DbSet<OrderArchive> OrderArchives { get; set; }
    public DbSet<OrderItem> OrderItems { get; set; }
    public DbSet<OrderItemComponent> OrderItemComponents { get; set; }
    public DbSet<Cart> Carts { get; set; }
    public DbSet<CartItem> CartItems { get; set; }
    public DbSet<CartItemComponent> CartItemComponents { get; set; }
    public DbSet<Review> Reviews { get; set; }
    public DbSet<ReviewImage> ReviewImages { get; set; }
    public DbSet<ProductEmbedding> ProductEmbeddings { get; set; }

    public DbSet<AppSetting> AppSettings { get; set; }
    public DbSet<Coupon> Coupons { get; set; }
    public DbSet<CouponUsage> CouponUsages { get; set; }
    public DbSet<WishlistItem> WishlistItems { get; set; }
    public DbSet<Notification> Notifications { get; set; }

    public DbSet<FaqDocument> FaqDocuments => Set<FaqDocument>();
    public DbSet<ChatSession> ChatSessions => Set<ChatSession>();
    public DbSet<ChatMessage> ChatMessages => Set<ChatMessage>();
    public DbSet<UserAddress> UserAddresses { get; set; }
    public DbSet<Store> Stores { get; set; }
    public DbSet<StoreInventory> StoreInventories { get; set; }
    public DbSet<ProductSize> ProductSizes { get; set; }
    public DbSet<StoreSizeInventory> StoreSizeInventories { get; set; }
    public DbSet<Size> Sizes { get; set; }
    public DbSet<StockReceipt> StockReceipts { get; set; }
    public DbSet<StockReceiptItem> StockReceiptItems { get; set; }
    public DbSet<Province> Provinces => Set<Province>();
    public DbSet<Ward> Wards => Set<Ward>();
    public DbSet<PriceCampaign> PriceCampaigns { get; set; }
    public DbSet<PriceCampaignItem> PriceCampaignItems { get; set; }
    public DbSet<PriceListStoreRow> PriceListStores { get; set; }
    public DbSet<Combo> Combos { get; set; }
    public DbSet<ComboItem> ComboItems { get; set; }
    public DbSet<ComboPromotion> ComboPromotions { get; set; }
    public DbSet<ReturnRequest> ReturnRequests { get; set; }
    public DbSet<OrderStatusHistory> OrderStatusHistories { get; set; }
    public DbSet<AuditLog> AuditLogs { get; set; }

    public DbSet<LocalizedMessage> LocalizedMessages { get; set; }
    public DbSet<LocalizedFieldName> LocalizedFieldNames { get; set; }
    public DbSet<FlashSale> FlashSales { get; set; }
    public DbSet<FlashSaleItem> FlashSaleItems { get; set; }
    public DbSet<OrderFlashSaleUsage> OrderFlashSaleUsages { get; set; }

    public DbSet<PopupBanner> PopupBanners { get; set; }
    public DbSet<Feedback> Feedbacks { get; set; }

    public DbSet<LoyaltyAccount> LoyaltyAccounts { get; set; }
    public DbSet<PointTransaction> PointTransactions { get; set; }

    // Loyalty reward programs
    public DbSet<CheckInProgram> CheckInPrograms => Set<CheckInProgram>();
    public DbSet<CheckInDayReward> CheckInDayRewards => Set<CheckInDayReward>();
    public DbSet<DailyCheckIn> DailyCheckIns => Set<DailyCheckIn>();
    public DbSet<SpinProgram> SpinPrograms => Set<SpinProgram>();
    public DbSet<SpinPrize> SpinPrizes => Set<SpinPrize>();
    public DbSet<SpinTicketLot> SpinTicketLots => Set<SpinTicketLot>();
    public DbSet<SpinHistory> SpinHistories => Set<SpinHistory>();
    public DbSet<MembershipProgram> MembershipPrograms => Set<MembershipProgram>();
    public DbSet<MembershipTier> MembershipTiers => Set<MembershipTier>();
    public DbSet<MembershipSpendEntry> MembershipSpendEntries => Set<MembershipSpendEntry>();
    public DbSet<VoucherTemplate> VoucherTemplates => Set<VoucherTemplate>();
    public DbSet<UserVoucher> UserVouchers => Set<UserVoucher>();

    public DbSet<OutboxMessage> OutboxMessages { get; set; }
    public DbSet<InboxMessage> InboxMessages { get; set; }

    private static readonly TimeZoneInfo _vnTz =
        TimeZoneInfo.FindSystemTimeZoneById("SE Asia Standard Time");

    private static DateTime NowVn() =>
        TimeZoneInfo.ConvertTimeFromUtc(DateTime.UtcNow, _vnTz);

    public override async Task<int> SaveChangesAsync(CancellationToken cancellationToken = default)
    {
        string? currentUserId = null;
        try { currentUserId = _currentUserService?.UserId; }
        catch { /* unauthenticated context (background jobs, migrations) */ }

        var now = NowVn();

        foreach (var entry in ChangeTracker.Entries<BaseAuditableEntity>())
        {
            if (entry.State == EntityState.Added)
            {
                entry.Entity.CreatedAt = now;
                entry.Entity.CreatedBy = currentUserId;
                entry.Entity.UpdatedAt = now;
                entry.Entity.UpdatedBy = currentUserId;
            }
            else if (entry.State == EntityState.Modified)
            {
                entry.Entity.UpdatedAt = now;
                entry.Entity.UpdatedBy = currentUserId;
            }
        }

        return await base.SaveChangesAsync(cancellationToken);
    }

    protected override void OnModelCreating(ModelBuilder modelBuilder)
    {
        base.OnModelCreating(modelBuilder);

        // Auto-discover all IEntityTypeConfiguration<T> in this assembly
        modelBuilder.ApplyConfigurationsFromAssembly(typeof(ApplicationDbContext).Assembly);
    }
}
