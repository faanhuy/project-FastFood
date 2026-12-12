using MediatR;
using SmartShop.Delivery.Application.Common.Models;
using SmartShop.Delivery.Domain.Entities;
using SmartShop.Delivery.Domain.Enums;
using SmartShop.Delivery.Domain.Interfaces;
using SmartShop.Delivery.Domain.Models;

namespace SmartShop.Delivery.Application.Features.Shipments.Queries.GetShipments;

public class GetShipmentsQueryHandler(
    IShipmentRepository shipmentRepository,
    ICourierRepository courierRepository)
    : IRequestHandler<GetShipmentsQuery, PagedResult<ShipmentListItemDto>>
{
    private const int MaxPageSize = 100;

    public async Task<PagedResult<ShipmentListItemDto>> Handle(GetShipmentsQuery request, CancellationToken ct)
    {
        var status = ShipmentStatusParser.ParseOptional(request.Status);

        // Chuẩn hóa input từ query string để repository luôn nhận giá trị hợp lệ.
        var page = request.Page < 1 ? 1 : request.Page;
        var pageSize = Math.Clamp(request.PageSize, 1, MaxPageSize);
        var skip = (page - 1) * pageSize;

        var (items, totalCount) = await shipmentRepository.SearchAsync(
            new ShipmentSearchFilter(
                status,
                request.StoreId,
                request.Date,
                request.Unassigned == true,
                skip,
                pageSize,
                request.StaleOnly,
                request.SlaMinutes),
            ct);

        var courierNames = await LoadCourierNamesAsync(items, ct);

        var now = DateTime.UtcNow;
        var dtos = items.Select(s =>
        {
            var courierName = s.CourierId.HasValue && courierNames.TryGetValue(s.CourierId.Value, out var name)
                ? name
                : null;
            var waiting = (int)Math.Max(0, (now - s.CreatedAt).TotalMinutes);
            var waitingForCourier = s.Status == ShipmentStatus.Pending && s.CourierId is null;
            var isOverdue = waitingForCourier && waiting >= request.SlaMinutes;
            var isNearDeadline = waitingForCourier && !isOverdue && waiting >= request.NearDeadlineMinutes;

            return ShipmentDtoMapper.ToListItem(
                s, courierName, waiting, isNearDeadline, isOverdue);
        }).ToList();

        return new PagedResult<ShipmentListItemDto>(dtos, page, pageSize, totalCount);
    }

    // Courier nằm ở bảng riêng → gom id và nạp 1 lần, không N+1 theo từng shipment.
    private async Task<Dictionary<Guid, string>> LoadCourierNamesAsync(
        List<Shipment> shipments, CancellationToken ct)
    {
        var courierIds = shipments
            .Where(s => s.CourierId.HasValue)
            .Select(s => s.CourierId!.Value)
            .Distinct()
            .ToList();

        if (courierIds.Count == 0)
            return new Dictionary<Guid, string>();

        var couriers = await courierRepository.GetByIdsAsync(courierIds, ct);
        return couriers.ToDictionary(c => c.Id, c => c.Name);
    }
}
