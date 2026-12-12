using SmartShop.Delivery.Domain.Enums;

namespace SmartShop.Delivery.Domain.Models;

/// <summary>Bộ lọc + phân trang cho bảng điều phối vận đơn của admin.</summary>
public record ShipmentSearchFilter(
    ShipmentStatus? Status,
    Guid? StoreId,
    DateOnly? Date,
    bool UnassignedOnly,
    int Skip,
    int Take,
    // Chỉ đơn chưa gán đã chờ quá SLA (đơn cũ nhất trước).
    bool StaleOnly = false,
    int SlaMinutes = 30);
