using MediatR;
using SmartShop.Delivery.Application.Common.Models;
using SmartShop.Delivery.Domain.Common.Exceptions;
using SmartShop.Delivery.Domain.Interfaces;

namespace SmartShop.Delivery.Application.Features.Shipments.Queries.GetAvailableShipments;

public class GetAvailableShipmentsQueryHandler(
    IShipmentRepository shipmentRepository,
    ICourierRepository courierRepository)
    : IRequestHandler<GetAvailableShipmentsQuery, PagedResult<AvailableShipmentDto>>
{
    private const int MaxPageSize = 100;

    public async Task<PagedResult<AvailableShipmentDto>> Handle(
        GetAvailableShipmentsQuery request, CancellationToken ct)
    {
        var courier = await courierRepository.GetByUserIdAsync(request.UserId, ct)
            ?? throw new NotFoundException("Courier", request.UserId);

        var page = request.Page < 1 ? 1 : request.Page;
        var pageSize = Math.Clamp(request.PageSize, 1, MaxPageSize);
        var skip = (page - 1) * pageSize;

        var now = DateTime.UtcNow;
        var createdAfter = now.AddMinutes(-request.SlaMinutes);

        var (items, totalCount) = await shipmentRepository.SearchAvailableForCourierAsync(
            courier.StoreIds, createdAfter, skip, pageSize, ct);

        var dtos = items.Select(s =>
        {
            var waiting = (int)Math.Max(0, (now - s.CreatedAt).TotalMinutes);
            var remaining = Math.Max(0, request.SlaMinutes - waiting);
            return new AvailableShipmentDto(
                s.Id, s.StoreId, s.Code, s.RecipientName, s.RecipientPhone,
                s.AddressLine, s.WardName, s.ProvinceName, s.CodExpected,
                s.CreatedAt, remaining);
        }).ToList();

        return new PagedResult<AvailableShipmentDto>(dtos, page, pageSize, totalCount);
    }
}
