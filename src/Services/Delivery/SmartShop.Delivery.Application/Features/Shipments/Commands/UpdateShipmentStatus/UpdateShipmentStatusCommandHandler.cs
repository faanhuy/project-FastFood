using MediatR;
using SmartShop.Delivery.Application.Common.Interfaces;
using SmartShop.Delivery.Application.Common.Services;
using SmartShop.Delivery.Application.Features.Shipments.Queries.GetShipmentByOrder;
using SmartShop.Delivery.Domain.Common.Exceptions;
using SmartShop.Delivery.Domain.Enums;
using SmartShop.Delivery.Domain.Interfaces;

namespace SmartShop.Delivery.Application.Features.Shipments.Commands.UpdateShipmentStatus;

public class UpdateShipmentStatusCommandHandler(
    IShipmentRepository shipmentRepository,
    IShipmentEventRepository shipmentEventRepository,
    ICourierRepository courierRepository,
    ShipmentStatusChangeRecorder recorder,
    ICoreShipmentStatusSyncService coreShipmentStatusSyncService,
    IUnitOfWork unitOfWork)
    : IRequestHandler<UpdateShipmentStatusCommand, ShipmentDto>
{
    public async Task<ShipmentDto> Handle(UpdateShipmentStatusCommand request, CancellationToken ct)
    {
        var shipment = await shipmentRepository.GetByIdAsync(request.ShipmentId, ct)
            ?? throw new NotFoundException("Shipment", request.ShipmentId);

        // Admin được đổi mọi vận đơn; tài xế chỉ được đổi vận đơn do mình phụ trách.
        string actor;
        if (request.IsAdmin)
        {
            actor = "admin";
        }
        else
        {
            var courier = await courierRepository.GetByUserIdAsync(request.ActorUserId, ct)
                ?? throw new NotFoundException("Courier", request.ActorUserId);

            // Tài khoản tài xế bị vô hiệu hóa coi như không tồn tại với app.
            if (!courier.IsActive)
                throw new NotFoundException("Courier", request.ActorUserId);

            if (shipment.CourierId != courier.Id)
                throw new ForbiddenException("error.delivery_shipment_not_owned", null);

            actor = courier.Name;
        }

        // Offline queue gửi lại cùng hành động (cùng clientEventId): đã xử lý rồi thì
        // trả trạng thái hiện tại, không áp dụng lần nữa (tránh tăng AttemptCount...).
        if (request.ClientEventId is Guid clientEventId &&
            await shipmentEventRepository.ExistsByClientEventIdAsync(clientEventId, ct))
        {
            return ShipmentDtoMapper.ToDto(shipment);
        }

        var from = shipment.Status;

        // State machine trong Shipment là chốt cuối; switch ở đây chỉ chọn đúng domain method theo input.
        switch (request.Status)
        {
            case ShipmentStatus.PickedUp:
                shipment.MarkPickedUp();
                break;
            case ShipmentStatus.OutForDelivery:
                shipment.MarkOutForDelivery();
                break;
            case ShipmentStatus.Delivered:
                shipment.MarkDelivered(request.CodCollected ?? 0, request.ProofImageUrl);
                break;
            case ShipmentStatus.Failed:
                if (string.IsNullOrWhiteSpace(request.Note))
                    throw new ConflictException("error.delivery_failure_reason_required", null);
                shipment.MarkFailed(request.Note);
                break;
            case ShipmentStatus.ReturnedToStore:
                shipment.MarkReturnedToStore();
                break;
            case ShipmentStatus.Cancelled:
                shipment.Cancel();
                break;
            default:
                throw new ConflictException("error.delivery_shipment_invalid_transition",
                    new Dictionary<string, string>
                    {
                        ["from"] = from.ToString(),
                        ["to"] = request.Status.ToString()
                    });
        }

        var statusChangedEvent = await recorder.RecordAsync(
            shipment, from, actor, request.Note, request.Latitude, request.Longitude,
            request.ClientEventId, ct);
        await unitOfWork.SaveChangesAsync(ct);

        // HTTP fallback sync trạng thái sang Core khi Kafka tắt (cloud free).
        await coreShipmentStatusSyncService.SyncAsync(statusChangedEvent, ct);

        return ShipmentDtoMapper.ToDto(shipment);
    }
}
