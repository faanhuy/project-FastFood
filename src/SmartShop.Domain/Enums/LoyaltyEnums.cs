namespace SmartShop.Domain.Enums;

/// <summary>Loại quà có thể phát từ điểm danh hoặc vòng quay.</summary>
public enum RewardType
{
    Points = 1,
    SpinTicket = 2,
    Voucher = 3,
    Product = 4,
    Combo = 5
}

/// <summary>Loại giải trên vòng quay. None = ô "chúc may mắn".</summary>
public enum SpinPrizeType
{
    None = 0,
    Voucher = 1,
    Product = 2,
    Points = 3,
    SpinTicket = 4
}

/// <summary>Nguồn tạo vé quay.</summary>
public enum SpinTicketSourceType
{
    CheckIn = 1,
    PointConversion = 2,
    Spin = 3,
    Admin = 4
}

/// <summary>Nguồn cấp voucher cho khách.</summary>
public enum VoucherSourceType
{
    CheckIn = 1,
    Spin = 2,
    Admin = 3
}

public enum UserVoucherStatus
{
    Available = 1,
    Used = 2,
    Expired = 3
}

/// <summary>Bút toán chi tiêu dùng để tính hạng thành viên.</summary>
public enum MembershipSpendType
{
    Earn = 1,
    Reverse = 2
}

/// <summary>Chính sách khi khách bỏ một ngày điểm danh.</summary>
public enum CheckInMissPolicy
{
    /// <summary>Bỏ ngày vẫn giữ chuỗi, lần điểm danh sau nhận mốc kế tiếp.</summary>
    KeepStreak = 1,

    /// <summary>Bỏ ngày thì chuỗi reset, lần sau nhận mốc 1.</summary>
    ResetStreak = 2
}
