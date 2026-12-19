using SmartShop.Domain.Common;
using SmartShop.Domain.Common.Exceptions;
using SmartShop.Domain.Enums;

namespace SmartShop.Domain.Entities;

/// <summary>Một ô thưởng trên vòng quay, kèm trọng số và số lượng còn lại.</summary>
public class SpinPrize : BaseAuditableEntity
{
    public Guid ProgramId { get; private set; }
    public string Label { get; private set; } = string.Empty;
    public string? ImageUrl { get; private set; }
    public string? Color { get; private set; }
    public int Weight { get; private set; }
    public SpinPrizeType PrizeType { get; private set; }

    /// <summary>null = không giới hạn số lượng.</summary>
    public int? RemainingQuantity { get; private set; }

    public decimal Points { get; private set; }
    public int SpinTickets { get; private set; }
    public Guid? VoucherTemplateId { get; private set; }
    public Guid? ProductId { get; private set; }
    public int SortOrder { get; private set; }

    public SpinProgram? Program { get; private set; }

    private SpinPrize() { }

    public static SpinPrize Create(
        Guid programId,
        string label,
        SpinPrizeType prizeType,
        int weight,
        int? remainingQuantity = null,
        decimal points = 0,
        int spinTickets = 0,
        Guid? voucherTemplateId = null,
        Guid? productId = null,
        string? imageUrl = null,
        string? color = null,
        int sortOrder = 0)
    {
        if (programId == Guid.Empty)
            throw new ConflictException("validation.program_id_invalid", null);
        if (weight < 1)
            throw new ConflictException("validation.spin_weight_invalid", null);
        if (remainingQuantity is < 0)
            throw new ConflictException("validation.inventory_non_negative", null);
        if (prizeType == SpinPrizeType.Voucher && voucherTemplateId is null)
            throw new ConflictException("validation.voucher_template_required", null);
        if (prizeType == SpinPrizeType.Product && productId is null)
            throw new ConflictException("validation.product_required", null);

        return new SpinPrize
        {
            ProgramId = programId,
            Label = label.Trim(),
            PrizeType = prizeType,
            Weight = weight,
            RemainingQuantity = remainingQuantity,
            Points = points,
            SpinTickets = spinTickets,
            VoucherTemplateId = voucherTemplateId,
            ProductId = productId,
            ImageUrl = imageUrl,
            Color = color,
            SortOrder = sortOrder
        };
    }

    public void Update(
        string label,
        SpinPrizeType prizeType,
        int weight,
        int? remainingQuantity,
        decimal points,
        int spinTickets,
        Guid? voucherTemplateId,
        Guid? productId,
        string? imageUrl,
        string? color,
        int sortOrder)
    {
        if (weight < 1)
            throw new ConflictException("validation.spin_weight_invalid", null);

        Label = label.Trim();
        PrizeType = prizeType;
        Weight = weight;
        RemainingQuantity = remainingQuantity;
        Points = points;
        SpinTickets = spinTickets;
        VoucherTemplateId = voucherTemplateId;
        ProductId = productId;
        ImageUrl = imageUrl;
        Color = color;
        SortOrder = sortOrder;
    }

    public bool IsAvailable() => RemainingQuantity is null or > 0;

    /// <summary>Trừ 1 phần quà khi quay trúng. Ném lỗi nếu đã hết.</summary>
    public void Consume()
    {
        if (RemainingQuantity is null) return;
        if (RemainingQuantity <= 0)
            throw new ConflictException("error.spin_prize_out_of_stock", null);
        RemainingQuantity--;
    }
}
