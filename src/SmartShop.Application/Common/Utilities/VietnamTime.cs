namespace SmartShop.Application.Common.Utilities;

/// <summary>
/// Giờ Việt Nam dùng thống nhất cho các mốc thời gian nghiệp vụ
/// (popup, khuyến mãi...) thay vì rải TimeZoneInfo khắp handler.
/// </summary>
public static class VietnamTime
{
    private static readonly TimeZoneInfo Tz =
        TimeZoneInfo.FindSystemTimeZoneById("SE Asia Standard Time");

    // Kind=Utc để dùng được làm tham số/giá trị cho cột timestamptz của PostgreSQL,
    // trong khi vẫn giữ nguyên giá trị giờ Việt Nam như cũ.
    public static DateTime Now =>
        DateTime.SpecifyKind(TimeZoneInfo.ConvertTimeFromUtc(DateTime.UtcNow, Tz), DateTimeKind.Utc);

    public static DateTime ToVietnam(DateTime utc) =>
        DateTime.SpecifyKind(
            utc.Kind == DateTimeKind.Local ? utc : TimeZoneInfo.ConvertTimeFromUtc(utc, Tz),
            DateTimeKind.Utc);
}
