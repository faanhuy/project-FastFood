using SmartShop.Delivery.Application.Features.Shipments.Queries.GetShipmentByOrder;
using SmartShop.Delivery.Application.Features.Shipments.Queries.GetShipments;
using SmartShop.Delivery.Domain.Entities;

namespace SmartShop.Delivery.Application.Features.Shipments;

/// <summary>
/// Mapper dùng chung cho mọi handler trả ShipmentDto (query đọc và command ghi) để shape API không lệch.
/// </summary>
public static class ShipmentDtoMapper
{
    public static ShipmentDto ToDto(Shipment s) => new(
        s.Id,
        s.OrderId,
        s.Code,
        s.Status.ToString(),
        s.CourierId,
        s.RecipientName,
        s.RecipientPhone,
        s.AddressLine,
        s.WardName,
        s.ProvinceName,
        s.CodExpected,
        s.CodCollected,
        s.AttemptCount,
        s.DeliveredAt,
        s.CreatedAt);

    public static ShipmentListItemDto ToListItem(
        Shipment s,
        string? courierName,
        int waitingMinutes = 0,
        bool isNearDeadline = false,
        bool isOverdue = false) => new(
        s.Id,
        s.OrderId,
        s.StoreId,
        s.Code,
        s.Status.ToString(),
        s.CourierId,
        courierName,
        s.RecipientName,
        s.RecipientPhone,
        s.AddressLine,
        s.WardName,
        s.ProvinceName,
        s.CodExpected,
        s.CodCollected,
        s.CreatedAt,
        waitingMinutes,
        isNearDeadline,
        isOverdue);
}
