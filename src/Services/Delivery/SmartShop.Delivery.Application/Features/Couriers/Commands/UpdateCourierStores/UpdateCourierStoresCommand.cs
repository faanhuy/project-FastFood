using MediatR;

namespace SmartShop.Delivery.Application.Features.Couriers.Commands.UpdateCourierStores;

/// <summary>Admin gán lại danh sách chi nhánh mà tài xế phục vụ.</summary>
public record UpdateCourierStoresCommand(Guid CourierId, IReadOnlyList<Guid> StoreIds)
    : IRequest<CourierDto>;

public record UpdateCourierStoresRequest(IReadOnlyList<Guid> StoreIds);
