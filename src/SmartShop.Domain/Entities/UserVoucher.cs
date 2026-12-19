using SmartShop.Domain.Common;
using SmartShop.Domain.Common.Exceptions;
using SmartShop.Domain.Enums;

namespace SmartShop.Domain.Entities;

/// <summary>Voucher cá nhân trong ví của khách, trỏ tới Coupon mã riêng đã phát hành.</summary>
public class UserVoucher : BaseAuditableEntity
{
    public Guid UserId { get; private set; }
    public Guid CouponId { get; private set; }
    public VoucherSourceType SourceType { get; private set; }
    public Guid? SourceId { get; private set; }
    public DateTime IssuedAt { get; private set; }
    public DateTime ExpiresAt { get; private set; }
    public UserVoucherStatus Status { get; private set; }
    public DateTime? UsedAt { get; private set; }
    public Guid? OrderId { get; private set; }

    /// <summary>Chống dùng voucher đồng thời ở 2 đơn.</summary>
    public byte[]? RowVersion { get; private set; }

    public Coupon? Coupon { get; private set; }

    private UserVoucher() { }

    public static UserVoucher Create(
        Guid userId,
        Guid couponId,
        VoucherSourceType sourceType,
        Guid? sourceId,
        DateTime issuedAt,
        DateTime expiresAt)
    {
        if (userId == Guid.Empty)
            throw new ConflictException("validation.user_id_invalid", null);
        if (couponId == Guid.Empty)
            throw new ConflictException("validation.coupon_id_invalid", null);
        if (expiresAt <= issuedAt)
            throw new ConflictException("validation.date_from_before_to", null);

        return new UserVoucher
        {
            UserId = userId,
            CouponId = couponId,
            SourceType = sourceType,
            SourceId = sourceId,
            IssuedAt = issuedAt,
            ExpiresAt = expiresAt,
            Status = UserVoucherStatus.Available
        };
    }

    public bool IsExpired(DateTime now) => ExpiresAt <= now;

    public bool IsAvailable(DateTime now) => Status == UserVoucherStatus.Available && !IsExpired(now);

    public void MarkUsed(Guid orderId, DateTime at)
    {
        if (Status != UserVoucherStatus.Available)
            throw new ConflictException("error.voucher_not_available", null);

        Status = UserVoucherStatus.Used;
        UsedAt = at;
        OrderId = orderId;
    }

    public void MarkExpired()
    {
        if (Status == UserVoucherStatus.Available)
            Status = UserVoucherStatus.Expired;
    }
}
