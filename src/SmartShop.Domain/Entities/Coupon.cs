using SmartShop.Domain.Common;
using SmartShop.Domain.Common.Exceptions;
using SmartShop.Domain.Enums;
namespace SmartShop.Domain.Entities;

public class Coupon : BaseAuditableEntity
{
    public DiscountType DiscountType { get; private set; }
    public string Code { get; private set; } = string.Empty;
    public decimal DiscountValue { get; private set; }
    public DateTime ExpiresAt { get; private set; }
    public int MaxUsage { get; private set; }
    public int UsedQuantity { get; private set; }
    public decimal MinOrderValue { get; private set; }
    public string? Description { get; private set; }
    public byte[]? RowVersion { get; private set; }

    // Voucher cá nhân (phát từ chương trình loyalty). Null = mã khuyến mãi công khai.
    public Guid? OwnerUserId { get; private set; }
    public Guid? ProductId { get; private set; }
    public Guid? VoucherTemplateId { get; private set; }
    public decimal? MaxDiscount { get; private set; }

    private Coupon() { }

    public static Coupon Create(
        string code,
        DiscountType discountType,
        decimal discountValue,
        DateTime expiresAt,
        int maxUsage,
        string description,
        decimal minOrderValue,
        Guid? ownerUserId = null,
        Guid? productId = null,
        Guid? voucherTemplateId = null,
        decimal? maxDiscount = null)
    {
        return new Coupon
        {
            Code = code,
            DiscountType = discountType,
            DiscountValue = discountValue,
            ExpiresAt = expiresAt,
            MaxUsage = maxUsage,
            MinOrderValue = minOrderValue,
            UsedQuantity = 0,
            Description = description,
            OwnerUserId = ownerUserId,
            ProductId = productId,
            VoucherTemplateId = voucherTemplateId,
            MaxDiscount = maxDiscount
        };
    }

    public void Update(DiscountType discountType, decimal discountValue, DateTime expiresAt, int maxUsage, string description, decimal minOrderValue)
    {
        DiscountType = discountType;
        DiscountValue = discountValue;
        ExpiresAt = expiresAt;
        MaxUsage = maxUsage;
        MinOrderValue = minOrderValue;
        Description = description;
    }

    public decimal CalculateDiscount(decimal orderTotal)
    {
        if (!MeetsMinOrderValue(orderTotal))
            throw new ConflictException("error.order_coupon_min_value",
                new Dictionary<string, string> { ["minValue"] = MinOrderValue.ToString("N0"), ["current"] = orderTotal.ToString("N0") });

        var discount = DiscountType == DiscountType.Percentage
            ? orderTotal * DiscountValue / 100
            : DiscountValue;

        discount = Math.Min(discount, orderTotal);

        return MaxDiscount.HasValue ? Math.Min(discount, MaxDiscount.Value) : discount;
    }

    /// <summary>
    /// Voucher gắn sản phẩm: chỉ giảm trên giá của MỘT sản phẩm đó.
    /// <paramref name="productUnitPrice"/> là giá 1 đơn vị, không phải tổng cả dòng
    /// (mua 5 món vẫn chỉ giảm 1 món).
    /// </summary>
    public decimal CalculateDiscountForProduct(decimal orderTotal, decimal productUnitPrice)
    {
        if (!ProductId.HasValue) return CalculateDiscount(orderTotal);

        if (!MeetsMinOrderValue(orderTotal))
            throw new ConflictException("error.order_coupon_min_value",
                new Dictionary<string, string> { ["minValue"] = MinOrderValue.ToString("N0"), ["current"] = orderTotal.ToString("N0") });

        if (productUnitPrice <= 0)
            throw new ConflictException("error.order_voucher_product_required", null);

        var discount = DiscountType == DiscountType.Percentage
            ? productUnitPrice * DiscountValue / 100
            : DiscountValue;

        discount = Math.Min(discount, productUnitPrice);

        return MaxDiscount.HasValue ? Math.Min(discount, MaxDiscount.Value) : discount;
    }

    public int RemainingUsage => MaxUsage - UsedQuantity;

    public bool IsExpired() => DateTime.UtcNow > ExpiresAt;
    public bool HasRemaining() => UsedQuantity < MaxUsage;
    public bool MeetsMinOrderValue(decimal orderTotal) => orderTotal >= MinOrderValue;
    public bool IsValidForOrder(decimal orderTotal) => MeetsMinOrderValue(orderTotal) && !IsExpired() && HasRemaining();

    /// <summary>Voucher cá nhân chỉ chủ sở hữu được dùng; mã công khai dùng tự do.</summary>
    public bool IsOwnedBy(Guid userId) => !OwnerUserId.HasValue || OwnerUserId == userId;

    public void Use()
    {
        if (IsExpired())
            throw new ConflictException("error.order_coupon_expired", new Dictionary<string, string> { ["code"] = Code });

        if (!HasRemaining())
            throw new ConflictException("error.order_coupon_used_up", new Dictionary<string, string> { ["code"] = Code });

        UsedQuantity++;
    }

    public void Refund()
    {
        if (UsedQuantity > 0)
            UsedQuantity--;
    }
    private readonly List<CouponUsage> _usages = new List<CouponUsage>();
    public IReadOnlyCollection<CouponUsage> Usages => _usages.AsReadOnly();
}
