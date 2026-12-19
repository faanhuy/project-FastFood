using SmartShop.Domain.Common;
using SmartShop.Domain.Common.Exceptions;
using SmartShop.Domain.Enums;

namespace SmartShop.Domain.Entities;

/// <summary>Quà của một mốc ngày trong chương trình điểm danh.</summary>
public class CheckInDayReward : BaseAuditableEntity
{
    public Guid ProgramId { get; private set; }
    public int DayIndex { get; private set; }
    public string Label { get; private set; } = string.Empty;
    public string? ImageUrl { get; private set; }
    public RewardType RewardType { get; private set; }
    public decimal Points { get; private set; }
    public int SpinTickets { get; private set; }
    public Guid? VoucherTemplateId { get; private set; }
    public Guid? ProductId { get; private set; }
    public int Quantity { get; private set; }

    public CheckInProgram? Program { get; private set; }

    private CheckInDayReward() { }

    public static CheckInDayReward Create(
        Guid programId,
        int dayIndex,
        string label,
        RewardType rewardType,
        decimal points = 0,
        int spinTickets = 0,
        Guid? voucherTemplateId = null,
        Guid? productId = null,
        int quantity = 1,
        string? imageUrl = null)
    {
        if (programId == Guid.Empty)
            throw new ConflictException("validation.program_id_invalid", null);
        if (dayIndex < 1)
            throw new ConflictException("validation.checkin_day_invalid", null);
        if (points < 0 || spinTickets < 0)
            throw new ConflictException("validation.inventory_non_negative", null);
        if (quantity < 1)
            throw new ConflictException("validation.quantity_invalid", null);
        if (rewardType == RewardType.Voucher && voucherTemplateId is null)
            throw new ConflictException("validation.voucher_template_required", null);
        if ((rewardType == RewardType.Product || rewardType == RewardType.Combo) && productId is null)
            throw new ConflictException("validation.product_required", null);

        return new CheckInDayReward
        {
            ProgramId = programId,
            DayIndex = dayIndex,
            Label = label.Trim(),
            ImageUrl = imageUrl,
            RewardType = rewardType,
            Points = points,
            SpinTickets = spinTickets,
            VoucherTemplateId = voucherTemplateId,
            ProductId = productId,
            Quantity = quantity
        };
    }

    public void Update(
        int dayIndex,
        string label,
        RewardType rewardType,
        decimal points,
        int spinTickets,
        Guid? voucherTemplateId,
        Guid? productId,
        int quantity,
        string? imageUrl)
    {
        if (dayIndex < 1)
            throw new ConflictException("validation.checkin_day_invalid", null);
        if (points < 0 || spinTickets < 0)
            throw new ConflictException("validation.inventory_non_negative", null);
        if (quantity < 1)
            throw new ConflictException("validation.quantity_invalid", null);

        DayIndex = dayIndex;
        Label = label.Trim();
        RewardType = rewardType;
        Points = points;
        SpinTickets = spinTickets;
        VoucherTemplateId = voucherTemplateId;
        ProductId = productId;
        Quantity = quantity;
        ImageUrl = imageUrl;
    }
}
