using SmartShop.Delivery.Domain.Common;
using SmartShop.Delivery.Domain.Common.Exceptions;
using SmartShop.Delivery.Domain.Enums;

namespace SmartShop.Delivery.Domain.Entities;

/// <summary>
/// Đối soát COD theo ngày cho từng tài xế: job tổng hợp số COD đã thu, admin xác nhận số tiền
/// đã nộp. Mỗi cặp (CourierId, Date) là duy nhất.
/// </summary>
public class CodRemittance : BaseAuditableEntity
{
    private CodRemittance() { }

    public Guid CourierId { get; private set; }
    public DateOnly Date { get; private set; }

    /// <summary>Tổng COD thu được từ các đơn giao xong trong ngày.</summary>
    public decimal ExpectedAmount { get; private set; }

    /// <summary>Số tiền admin đã nhận khi xác nhận nộp.</summary>
    public decimal RemittedAmount { get; private set; }

    public CodRemittanceStatus Status { get; private set; }
    public DateTime? ConfirmedAt { get; private set; }
    public Guid? ConfirmedBy { get; private set; }

    public static CodRemittance Create(Guid courierId, DateOnly date, decimal expectedAmount)
    {
        if (courierId == Guid.Empty)
            throw new ArgumentException("CourierId is required.", nameof(courierId));
        ArgumentOutOfRangeException.ThrowIfNegative(expectedAmount);

        return new CodRemittance
        {
            CourierId = courierId,
            Date = date,
            ExpectedAmount = expectedAmount,
            Status = CodRemittanceStatus.Pending
        };
    }

    /// <summary>Job tổng hợp chạy lại thì cập nhật số phải nộp; đã xác nhận thì không sửa.</summary>
    public void UpdateExpected(decimal expectedAmount)
    {
        ArgumentOutOfRangeException.ThrowIfNegative(expectedAmount);
        EnsurePending();
        ExpectedAmount = expectedAmount;
    }

    /// <summary>Admin xác nhận đã nhận tiền nộp của tài xế.</summary>
    public void Confirm(decimal remittedAmount, Guid adminId)
    {
        ArgumentOutOfRangeException.ThrowIfNegative(remittedAmount);
        if (adminId == Guid.Empty)
            throw new ArgumentException("AdminId is required.", nameof(adminId));
        EnsurePending();

        RemittedAmount = remittedAmount;
        Status = CodRemittanceStatus.Confirmed;
        ConfirmedAt = DateTime.UtcNow;   // UTC: Npgsql timestamptz
        ConfirmedBy = adminId;
    }

    private void EnsurePending()
    {
        if (Status == CodRemittanceStatus.Confirmed)
            throw new ConflictException("error.delivery_cod_remittance_confirmed",
                new Dictionary<string, string> { ["id"] = Id.ToString() });
    }
}
