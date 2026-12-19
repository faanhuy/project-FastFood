using SmartShop.Domain.Common;
using SmartShop.Domain.Common.Exceptions;
using SmartShop.Domain.Enums;

namespace SmartShop.Domain.Entities;

/// <summary>
/// Bút toán chi tiêu dùng để tính hạng. Earn khi đơn đã giao, Reverse khi đơn đã giao
/// bị huỷ/hoàn trả. Unique (OrderId, Type) đảm bảo mỗi loại chỉ ghi một lần.
/// </summary>
public class MembershipSpendEntry : BaseAuditableEntity
{
    public Guid UserId { get; private set; }
    public Guid OrderId { get; private set; }

    /// <summary>Dương khi Earn, âm khi Reverse.</summary>
    public decimal Amount { get; private set; }

    public MembershipSpendType Type { get; private set; }
    public Guid? TierBeforeId { get; private set; }
    public Guid? TierAfterId { get; private set; }

    private MembershipSpendEntry() { }

    public static MembershipSpendEntry Create(
        Guid userId,
        Guid orderId,
        decimal amount,
        MembershipSpendType type,
        Guid? tierBeforeId,
        Guid? tierAfterId)
    {
        if (userId == Guid.Empty)
            throw new ConflictException("validation.user_id_invalid", null);
        if (orderId == Guid.Empty)
            throw new ConflictException("validation.order_id_invalid", null);
        if (type == MembershipSpendType.Earn && amount < 0)
            throw new ConflictException("validation.inventory_non_negative", null);
        if (type == MembershipSpendType.Reverse && amount > 0)
            throw new ConflictException("validation.inventory_non_negative", null);

        return new MembershipSpendEntry
        {
            UserId = userId,
            OrderId = orderId,
            Amount = amount,
            Type = type,
            TierBeforeId = tierBeforeId,
            TierAfterId = tierAfterId
        };
    }
}
