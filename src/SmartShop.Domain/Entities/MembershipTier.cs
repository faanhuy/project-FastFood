using SmartShop.Domain.Common;
using SmartShop.Domain.Common.Exceptions;

namespace SmartShop.Domain.Entities;

/// <summary>Một hạng trong chương trình thành viên, xác định bằng mốc chi tiêu tối thiểu.</summary>
public class MembershipTier : BaseAuditableEntity
{
    public Guid ProgramId { get; private set; }
    public string Name { get; private set; } = string.Empty;
    public decimal MinSpend { get; private set; }
    public int Level { get; private set; }
    public string? Color { get; private set; }
    public string? IconUrl { get; private set; }
    public string? BenefitsJson { get; private set; }

    public MembershipProgram? Program { get; private set; }

    private MembershipTier() { }

    public static MembershipTier Create(
        Guid programId,
        string name,
        decimal minSpend,
        int level,
        string? color = null,
        string? iconUrl = null,
        string? benefitsJson = null)
    {
        if (programId == Guid.Empty)
            throw new ConflictException("validation.program_id_invalid", null);
        ArgumentException.ThrowIfNullOrWhiteSpace(name);
        if (minSpend < 0)
            throw new ConflictException("validation.inventory_non_negative", null);
        if (level < 0)
            throw new ConflictException("validation.membership_level_invalid", null);

        return new MembershipTier
        {
            ProgramId = programId,
            Name = name.Trim(),
            MinSpend = minSpend,
            Level = level,
            Color = color,
            IconUrl = iconUrl,
            BenefitsJson = benefitsJson
        };
    }

    public void Update(
        string name,
        decimal minSpend,
        int level,
        string? color,
        string? iconUrl,
        string? benefitsJson)
    {
        ArgumentException.ThrowIfNullOrWhiteSpace(name);
        if (minSpend < 0)
            throw new ConflictException("validation.inventory_non_negative", null);

        Name = name.Trim();
        MinSpend = minSpend;
        Level = level;
        Color = color;
        IconUrl = iconUrl;
        BenefitsJson = benefitsJson;
    }
}
