using SmartShop.Domain.Common;
using SmartShop.Domain.Common.Exceptions;

namespace SmartShop.Domain.Entities;

/// <summary>
/// Chương trình vòng quay may mắn. Admin cấu hình header, danh sách giải, giá đổi vé
/// và giới hạn đổi vé mỗi ngày.
/// </summary>
public class SpinProgram : BaseAuditableEntity
{
    public string Name { get; private set; } = string.Empty;
    public string HeaderTitle { get; private set; } = string.Empty;
    public string? HeaderSubtitle { get; private set; }
    public string? BannerImageUrl { get; private set; }
    public DateTime StartAt { get; private set; }
    public DateTime EndAt { get; private set; }
    public bool IsActive { get; private set; }

    /// <summary>Số điểm cần để đổi 1 vé quay.</summary>
    public int PointsPerTicket { get; private set; }

    /// <summary>Số vé tối đa được đổi bằng điểm trong một ngày. 0 = không giới hạn.</summary>
    public int MaxTicketsPerDayFromPoints { get; private set; }

    /// <summary>Số lượt quay tối đa mỗi ngày. 0 = không giới hạn.</summary>
    public int DailySpinLimit { get; private set; }

    private readonly List<SpinPrize> _prizes = [];
    public IReadOnlyCollection<SpinPrize> Prizes => _prizes.AsReadOnly();

    private SpinProgram() { }

    public static SpinProgram Create(
        string name,
        string headerTitle,
        string? headerSubtitle,
        string? bannerImageUrl,
        DateTime startAt,
        DateTime endAt,
        int pointsPerTicket,
        int maxTicketsPerDayFromPoints,
        int dailySpinLimit)
    {
        ArgumentException.ThrowIfNullOrWhiteSpace(name);
        ArgumentException.ThrowIfNullOrWhiteSpace(headerTitle);
        if (endAt <= startAt)
            throw new ConflictException("validation.date_from_before_to", null);
        if (pointsPerTicket < 1)
            throw new ConflictException("validation.spin_points_per_ticket_invalid", null);
        if (maxTicketsPerDayFromPoints < 0 || dailySpinLimit < 0)
            throw new ConflictException("validation.inventory_non_negative", null);

        return new SpinProgram
        {
            Name = name.Trim(),
            HeaderTitle = headerTitle.Trim(),
            HeaderSubtitle = headerSubtitle?.Trim(),
            BannerImageUrl = bannerImageUrl,
            StartAt = startAt,
            EndAt = endAt,
            IsActive = true,
            PointsPerTicket = pointsPerTicket,
            MaxTicketsPerDayFromPoints = maxTicketsPerDayFromPoints,
            DailySpinLimit = dailySpinLimit
        };
    }

    public void Update(
        string name,
        string headerTitle,
        string? headerSubtitle,
        string? bannerImageUrl,
        DateTime startAt,
        DateTime endAt,
        int pointsPerTicket,
        int maxTicketsPerDayFromPoints,
        int dailySpinLimit)
    {
        ArgumentException.ThrowIfNullOrWhiteSpace(name);
        ArgumentException.ThrowIfNullOrWhiteSpace(headerTitle);
        if (endAt <= startAt)
            throw new ConflictException("validation.date_from_before_to", null);
        if (pointsPerTicket < 1)
            throw new ConflictException("validation.spin_points_per_ticket_invalid", null);

        Name = name.Trim();
        HeaderTitle = headerTitle.Trim();
        HeaderSubtitle = headerSubtitle?.Trim();
        BannerImageUrl = bannerImageUrl;
        StartAt = startAt;
        EndAt = endAt;
        PointsPerTicket = pointsPerTicket;
        MaxTicketsPerDayFromPoints = maxTicketsPerDayFromPoints;
        DailySpinLimit = dailySpinLimit;
    }

    public void Activate() => IsActive = true;
    public void Deactivate() => IsActive = false;

    public bool IsEffectiveAt(DateTime at) => IsActive && StartAt <= at && at <= EndAt;

    public void ReplacePrizes(IEnumerable<SpinPrize> prizes)
    {
        _prizes.Clear();
        _prizes.AddRange(prizes);
    }

    public IReadOnlyList<SpinPrize> GetAvailablePrizes()
        => _prizes.Where(p => p.IsAvailable()).OrderBy(p => p.SortOrder).ToList();
}
