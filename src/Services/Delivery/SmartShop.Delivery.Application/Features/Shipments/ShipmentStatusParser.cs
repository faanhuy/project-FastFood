using SmartShop.Delivery.Domain.Common.Exceptions;
using SmartShop.Delivery.Domain.Enums;

namespace SmartShop.Delivery.Application.Features.Shipments;

/// <summary>Parse status từ query string dùng chung cho các handler danh sách shipment.</summary>
public static class ShipmentStatusParser
{
    public static ShipmentStatus? ParseOptional(string? raw)
    {
        if (string.IsNullOrWhiteSpace(raw))
            return null;

        // Enum.TryParse nhận cả chuỗi số ("99") → phải kiểm tra lại bằng IsDefined.
        if (!Enum.TryParse<ShipmentStatus>(raw, ignoreCase: true, out var parsed) || !Enum.IsDefined(parsed))
            throw new ConflictException("error.delivery_shipment_invalid_status",
                new Dictionary<string, string> { ["status"] = raw });

        return parsed;
    }
}
