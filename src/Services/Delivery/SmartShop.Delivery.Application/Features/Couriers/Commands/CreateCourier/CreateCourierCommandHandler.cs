using MediatR;
using SmartShop.Delivery.Application.Common.Interfaces;
using SmartShop.Delivery.Domain.Common.Exceptions;
using SmartShop.Delivery.Domain.Entities;
using SmartShop.Delivery.Domain.Interfaces;

namespace SmartShop.Delivery.Application.Features.Couriers.Commands.CreateCourier;

public class CreateCourierCommandHandler(ICourierRepository courierRepository, IUnitOfWork unitOfWork)
    : IRequestHandler<CreateCourierCommand, CourierDto>
{
    public async Task<CourierDto> Handle(CreateCourierCommand request, CancellationToken ct)
    {
        // Mỗi user chỉ có một hồ sơ tài xế (unique index UserId ở DB là chốt cuối).
        if (await courierRepository.ExistsByUserIdAsync(request.UserId, ct))
            throw new ConflictException("error.delivery_courier_already_exists",
                new Dictionary<string, string> { ["userId"] = request.UserId.ToString() });

        var courier = Courier.Create(
            request.UserId, request.StoreIds, request.Name, request.Phone, request.Vehicle);

        await courierRepository.AddAsync(courier, ct);
        await unitOfWork.SaveChangesAsync(ct);

        return CourierDtoMapper.ToDto(courier);
    }
}
