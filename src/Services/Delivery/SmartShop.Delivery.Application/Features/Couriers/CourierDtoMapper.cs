using SmartShop.Delivery.Domain.Entities;

namespace SmartShop.Delivery.Application.Features.Couriers;

public static class CourierDtoMapper
{
    public static CourierDto ToDto(Courier c) => new(
        c.Id, c.UserId, c.StoreIds, c.Name, c.Phone, c.Vehicle, c.IsActive, c.CreatedAt);
}
