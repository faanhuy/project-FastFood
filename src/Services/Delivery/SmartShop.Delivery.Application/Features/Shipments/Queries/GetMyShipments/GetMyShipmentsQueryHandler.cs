using MediatR;
using SmartShop.Delivery.Application.Common.Models;
using SmartShop.Delivery.Application.Features.Shipments.Queries.GetShipments;
using SmartShop.Delivery.Domain.Common.Exceptions;
using SmartShop.Delivery.Domain.Interfaces;

namespace SmartShop.Delivery.Application.Features.Shipments.Queries.GetMyShipments;

public class GetMyShipmentsQueryHandler(
    IShipmentRepository shipmentRepository,
    ICourierRepository courierRepository)
    : IRequestHandler<GetMyShipmentsQuery, PagedResult<ShipmentListItemDto>>
{
    private const int MaxPageSize = 100;

    public async Task<PagedResult<ShipmentListItemDto>> Handle(
        GetMyShipmentsQuery request, CancellationToken ct)
    {
        // JWT chỉ có userId; hồ sơ courier (id, store, tên) nằm ở bảng Couriers.
        var courier = await courierRepository.GetByUserIdAsync(request.UserId, ct)
            ?? throw new NotFoundException("Courier", request.UserId);

        // Tài khoản tài xế bị vô hiệu hóa coi như không tồn tại với app.
        if (!courier.IsActive)
            throw new NotFoundException("Courier", request.UserId);

        var status = ShipmentStatusParser.ParseOptional(request.Status);

        var page = request.Page < 1 ? 1 : request.Page;
        var pageSize = Math.Clamp(request.PageSize, 1, MaxPageSize);
        var skip = (page - 1) * pageSize;

        var (items, totalCount) = await shipmentRepository.SearchByCourierAsync(
            courier.Id, status, request.Active == true, skip, pageSize, ct);

        var dtos = items.Select(s => new ShipmentListItemDto(
            s.Id,
            s.OrderId,
            s.StoreId,
            s.Code,
            s.Status.ToString(),
            s.CourierId,
            courier.Name,
            s.RecipientName,
            s.RecipientPhone,
            s.AddressLine,
            s.WardName,
            s.ProvinceName,
            s.CodExpected,
            s.CodCollected,
            s.CreatedAt)).ToList();

        return new PagedResult<ShipmentListItemDto>(dtos, page, pageSize, totalCount);
    }
}
