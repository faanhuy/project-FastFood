namespace SmartShop.Delivery.Application.Common.Models;

/// <summary>
/// Kết quả phân trang dùng chung cho các query danh sách của Delivery service.
/// TotalPages tính sẵn để client không phải tự chia và làm tròn.
/// </summary>
public record PagedResult<T>(List<T> Items, int Page, int PageSize, int TotalCount)
{
    public int TotalPages => PageSize <= 0 ? 0 : (int)Math.Ceiling(TotalCount / (double)PageSize);
}
