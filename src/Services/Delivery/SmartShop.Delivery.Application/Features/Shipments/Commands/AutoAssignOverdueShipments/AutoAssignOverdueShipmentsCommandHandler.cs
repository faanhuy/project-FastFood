using MediatR;
using SmartShop.Delivery.Application.Common.Interfaces;
using SmartShop.Delivery.Application.Common.Services;
using SmartShop.Delivery.Domain.Common.Exceptions;
using SmartShop.Delivery.Domain.Entities;
using SmartShop.Delivery.Domain.Interfaces;

namespace SmartShop.Delivery.Application.Features.Shipments.Commands.AutoAssignOverdueShipments;

public class AutoAssignOverdueShipmentsCommandHandler(
    IShipmentRepository shipmentRepository,
    ICourierRepository courierRepository,
    ShipmentAssignmentService assignmentService,
    ICoreShipmentStatusSyncService coreShipmentStatusSyncService,
    IUnitOfWork unitOfWork)
    : IRequestHandler<AutoAssignOverdueShipmentsCommand, AutoAssignResultDto>
{
    public async Task<AutoAssignResultDto> Handle(
        AutoAssignOverdueShipmentsCommand request, CancellationToken ct)
    {
        var cutoff = DateTime.UtcNow.AddMinutes(-request.SlaMinutes);
        var shipments = await shipmentRepository.GetStaleUnassignedAsync(
            cutoff, request.BatchSize, ct);

        if (shipments.Count == 0)
            return new AutoAssignResultDto(0, 0);

        var couriersByStore = new Dictionary<Guid, List<Courier>>();
        var activeCounts = new Dictionary<Guid, int>();
        var assigned = 0;
        var skipped = 0;

        foreach (var shipment in shipments)
        {
            if (!couriersByStore.TryGetValue(shipment.StoreId, out var couriers))
            {
                couriers = (await courierRepository.GetByStoreAsync(shipment.StoreId, ct))
                    .Where(c => c.IsActive)
                    .ToList();
                couriersByStore[shipment.StoreId] = couriers;
            }

            Courier? best = null;
            var bestCount = int.MaxValue;

            foreach (var courier in couriers)
            {
                if (!activeCounts.ContainsKey(courier.Id))
                    activeCounts[courier.Id] = await shipmentRepository
                        .CountActiveByCourierAsync(courier.Id, ct);

                var count = activeCounts[courier.Id];
                if (count >= request.MaxActivePerCourier) continue;

                if (count < bestCount ||
                    (count == bestCount && best is not null &&
                     string.CompareOrdinal(courier.Name, best.Name) < 0))
                {
                    best = courier;
                    bestCount = count;
                }
            }

            if (best is null)
            {
                skipped++;
                continue;
            }

            try
            {
                var statusChangedEvent = await assignmentService.AssignAsync(
                    shipment, best, "system", notifyCourier: true, ct);
                await unitOfWork.SaveChangesAsync(ct);
                await coreShipmentStatusSyncService.SyncAsync(statusChangedEvent, ct);
                activeCounts[best.Id]++;
                assigned++;
            }
            catch (Exception ex) when (ex is ConflictException or ConcurrencyException)
            {
                // Đơn vừa được admin/khách xử lý hoặc tài xế khác nhận trước → bỏ qua, vòng sau tính lại.
                skipped++;
            }
        }

        return new AutoAssignResultDto(assigned, skipped);
    }
}
