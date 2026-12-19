using SmartShop.Domain.Common;
using SmartShop.Domain.Common.Exceptions;
using SmartShop.Domain.Enums;

namespace SmartShop.Domain.Entities;

/// <summary>
/// Mẫu voucher admin tạo. Khi phát hành cho khách sẽ sinh một Coupon mã riêng
/// (OwnerUserId = khách) và một UserVoucher trong ví.
/// </summary>
public class VoucherTemplate : BaseAuditableEntity
{
    public string Name { get; private set; } = string.Empty;
    public string? Description { get; private set; }
    public DiscountType DiscountType { get; private set; }
    public decimal DiscountValue { get; private set; }
    public decimal? MaxDiscount { get; private set; }
    public decimal MinOrderValue { get; private set; }
    public int ValidDays { get; private set; }
    public Guid? ProductId { get; private set; }
    public Guid? CategoryId { get; private set; }
    public bool IsActive { get; private set; }

    private VoucherTemplate() { }

    public static VoucherTemplate Create(
        string name,
        string? description,
        DiscountType discountType,
        decimal discountValue,
        decimal? maxDiscount,
        decimal minOrderValue,
        int validDays,
        Guid? productId = null,
        Guid? categoryId = null)
    {
        Validate(name, discountValue, maxDiscount, minOrderValue, validDays);

        return new VoucherTemplate
        {
            Name = name.Trim(),
            Description = description?.Trim(),
            DiscountType = discountType,
            DiscountValue = discountValue,
            MaxDiscount = maxDiscount,
            MinOrderValue = minOrderValue,
            ValidDays = validDays,
            ProductId = productId,
            CategoryId = categoryId,
            IsActive = true
        };
    }

    public void Update(
        string name,
        string? description,
        DiscountType discountType,
        decimal discountValue,
        decimal? maxDiscount,
        decimal minOrderValue,
        int validDays,
        Guid? productId,
        Guid? categoryId)
    {
        Validate(name, discountValue, maxDiscount, minOrderValue, validDays);

        Name = name.Trim();
        Description = description?.Trim();
        DiscountType = discountType;
        DiscountValue = discountValue;
        MaxDiscount = maxDiscount;
        MinOrderValue = minOrderValue;
        ValidDays = validDays;
        ProductId = productId;
        CategoryId = categoryId;
    }

    public void Activate() => IsActive = true;
    public void Deactivate() => IsActive = false;

    private static void Validate(
        string name,
        decimal discountValue,
        decimal? maxDiscount,
        decimal minOrderValue,
        int validDays)
    {
        ArgumentException.ThrowIfNullOrWhiteSpace(name);
        if (discountValue <= 0)
            throw new ConflictException("validation.discount_value_invalid", null);
        if (maxDiscount is < 0 || minOrderValue < 0)
            throw new ConflictException("validation.inventory_non_negative", null);
        if (validDays < 1)
            throw new ConflictException("validation.voucher_valid_days_invalid", null);
    }
}
