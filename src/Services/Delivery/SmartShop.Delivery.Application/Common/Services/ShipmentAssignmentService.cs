using System.Text.Json;
using SmartShop.Contracts.Events;
using SmartShop.Delivery.Application.Common.Interfaces;
using SmartShop.Delivery.Domain.Common.Exceptions;
using SmartShop.Delivery.Domain.Entities;
using SmartShop.Delivery.Domain.Interfaces;

namespace SmartShop.Delivery.Application.Common.Services;

/// <summary>
/// Một chỗ duy nhất cho nghiệp vụ gán đơn: validate tài xế, đổi trạng thái, tạo thông báo
/// và ghi ShipmentEvent/outbox. Dùng chung cho admin gán, bulk, auto-assign và tài xế tự nhận.
/// Caller chịu trách nhiệm SaveChanges.
/// </summary>
public class ShipmentAssignmentService(
    IDriverNotificationRepository notificationRepository,
    ShipmentStatusChangeRecorder recorder)
{
    public async Task<ShipmentStatusChangedIntegrationEvent> AssignAsync(
        Shipment shipment,
        Courier courier,
        string actor,
        bool notifyCourier,
        CancellationToken ct = default)
    {
        // Tài xế đã nghỉ coi như không còn phục vụ → cùng lỗi 404 với không tồn tại.
        if (!courier.IsActive)
            throw new NotFoundException("Courier", courier.Id);

        if (!courier.Serves(shipment.StoreId))
            throw new ConflictException("error.delivery_courier_wrong_store",
                new Dictionary<string, string>
                {
                    ["courierStoreIds"] = string.Join(",", courier.StoreIds),
                    ["shipmentStoreId"] = shipment.StoreId.ToString()
                });

        var from = shipment.Status;

        // State machine tự ném ConflictException nếu transition không hợp lệ (đã nhận, đã giao...).
        shipment.Assign(courier.Id);

        if (notifyCourier)
        {
            var paramsJson = JsonSerializer.Serialize(new
            {
                shipmentCode = shipment.Code,
                recipientName = shipment.RecipientName,
                address = shipment.AddressLine
            });

            await notificationRepository.AddAsync(
                DriverNotification.Create(
                    courier.UserId,
                    "notification.shipmentAssignedTitle",
                    "notification.shipmentAssignedBody",
                    paramsJson,
                    shipment.Id,
                    shipment.OrderId),
                ct);
        }

        return await recorder.RecordAsync(shipment, from, actor, null, null, null, null, ct);
    }
}
