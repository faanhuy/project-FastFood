namespace SmartShop.Application.Common.Utilities;

/// <summary>
/// Giờ Việt Nam dùng thống nhất cho các mốc thời gian nghiệp vụ
/// (popup, khuyến mãi...) thay vì rải TimeZoneInfo khắp handler.
/// </summary>
public static class VietnamTime
{
    private static readonly TimeZoneInfo Tz =
        TimeZoneInfo.FindSystemTimeZoneById("SE Asia Standard Time");

    public static DateTime Now => TimeZoneInfo.ConvertTimeFromUtc(DateTime.UtcNow, Tz);

    public static DateTime ToVietnam(DateTime utc) =>
        utc.Kind == DateTimeKind.Local ? utc : TimeZoneInfo.ConvertTimeFromUtc(utc, Tz);
}
