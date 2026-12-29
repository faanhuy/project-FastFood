namespace SmartShop.Application.Common.Utilities;

/// <summary>
/// Giờ Việt Nam thống nhất cho các mốc thời gian nghiệp vụ.
/// </summary>
public static class VietnamTime
{
    private static readonly TimeZoneInfo Tz = ResolveTimeZone();

    private static TimeZoneInfo ResolveTimeZone()
    {
        // Windows uses "SE Asia Standard Time"; Linux containers (Render) use IANA "Asia/Ho_Chi_Minh".
        try { return TimeZoneInfo.FindSystemTimeZoneById("SE Asia Standard Time"); }
        catch (TimeZoneNotFoundException)
        {
            return TimeZoneInfo.FindSystemTimeZoneById("Asia/Ho_Chi_Minh");
        }
        catch (InvalidTimeZoneException)
        {
            return TimeZoneInfo.FindSystemTimeZoneById("Asia/Ho_Chi_Minh");
        }
    }

    // Kind=Utc để dùng được làm tham số/giá trị cho cột timestamptz của PostgreSQL,
    // trong khi vẫn giữ nguyên giá trị giờ Việt Nam như cũ.
    public static DateTime Now =>
        DateTime.SpecifyKind(TimeZoneInfo.ConvertTimeFromUtc(DateTime.UtcNow, Tz), DateTimeKind.Utc);

    public static DateTime ToVietnam(DateTime utc) =>
        DateTime.SpecifyKind(
            utc.Kind == DateTimeKind.Local ? utc : TimeZoneInfo.ConvertTimeFromUtc(utc, Tz),
            DateTimeKind.Utc);
}
