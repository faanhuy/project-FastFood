using SmartShop.Domain.Common;
using SmartShop.Domain.Common.Exceptions;

namespace SmartShop.Domain.Entities;

/// <summary>
/// Lịch sử một lượt quay. PrizeSnapshot giữ nguyên tên/loại giải tại thời điểm quay,
/// ClientRequestId unique để retry mạng không bị trừ vé hai lần.
/// </summary>
public class SpinHistory : BaseAuditableEntity
{
    public Guid UserId { get; private set; }
    public Guid ProgramId { get; private set; }
    public Guid PrizeId { get; private set; }
    public int CostTickets { get; private set; }
    public string PrizeSnapshot { get; private set; } = "{}";
    public string ClientRequestId { get; private set; } = string.Empty;

    private SpinHistory() { }

    public static SpinHistory Create(
        Guid userId,
        Guid programId,
        Guid prizeId,
        int costTickets,
        string prizeSnapshot,
        string clientRequestId)
    {
        if (userId == Guid.Empty)
            throw new ConflictException("validation.user_id_invalid", null);
        if (programId == Guid.Empty)
            throw new ConflictException("validation.program_id_invalid", null);
        if (prizeId == Guid.Empty)
            throw new ConflictException("validation.spin_prize_invalid", null);
        if (costTickets < 1)
            throw new ConflictException("validation.quantity_invalid", null);
        ArgumentException.ThrowIfNullOrWhiteSpace(clientRequestId);

        return new SpinHistory
        {
            UserId = userId,
            ProgramId = programId,
            PrizeId = prizeId,
            CostTickets = costTickets,
            PrizeSnapshot = string.IsNullOrWhiteSpace(prizeSnapshot) ? "{}" : prizeSnapshot,
            ClientRequestId = clientRequestId.Trim()
        };
    }

    /// <summary>Ghi kết quả cuối cùng (kèm voucher phát sinh) sau khi cấp quà.</summary>
    public void SetPrizeSnapshot(string snapshot)
        => PrizeSnapshot = string.IsNullOrWhiteSpace(snapshot) ? "{}" : snapshot;
}
