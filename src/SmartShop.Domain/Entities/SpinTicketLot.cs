using SmartShop.Domain.Common;
using SmartShop.Domain.Common.Exceptions;
using SmartShop.Domain.Enums;

namespace SmartShop.Domain.Entities;

/// <summary>
/// Một lô vé quay. Vé được tiêu FIFO theo hạn gần nhất; mỗi lô có hạn riêng nên
/// mọi vé đều truy vết được nguồn và ngày hết hạn.
/// </summary>
public class SpinTicketLot : BaseAuditableEntity
{
    public Guid UserId { get; private set; }

    /// <summary>Chương trình vòng quay sở hữu vé. null = vé chung, dùng cho mọi chương trình.</summary>
    public Guid? ProgramId { get; private set; }

    public SpinTicketSourceType SourceType { get; private set; }
    public Guid? SourceId { get; private set; }
    public int Quantity { get; private set; }
    public int Remaining { get; private set; }
    public DateTime ExpiresAt { get; private set; }

    /// <summary>Chống 2 lượt quay đồng thời tiêu cùng một vé.</summary>
    public byte[]? RowVersion { get; private set; }

    private SpinTicketLot() { }

    public static SpinTicketLot Create(
        Guid userId,
        int quantity,
        SpinTicketSourceType sourceType,
        Guid? sourceId,
        DateTime expiresAt,
        Guid? programId = null)
    {
        if (userId == Guid.Empty)
            throw new ConflictException("validation.user_id_invalid", null);
        if (quantity < 1)
            throw new ConflictException("validation.quantity_invalid", null);

        return new SpinTicketLot
        {
            UserId = userId,
            ProgramId = programId == Guid.Empty ? null : programId,
            Quantity = quantity,
            Remaining = quantity,
            SourceType = sourceType,
            SourceId = sourceId,
            ExpiresAt = expiresAt
        };
    }

    public bool IsExpired(DateTime now) => ExpiresAt <= now;

    public bool IsUsable(DateTime now) => Remaining > 0 && !IsExpired(now);

    /// <summary>Tiêu tối đa <paramref name="amount"/> vé, trả về số thực sự đã tiêu.</summary>
    public int Consume(int amount, DateTime now)
    {
        if (amount < 1) return 0;
        if (!IsUsable(now)) return 0;

        var consumed = Math.Min(amount, Remaining);
        Remaining -= consumed;
        return consumed;
    }
}
