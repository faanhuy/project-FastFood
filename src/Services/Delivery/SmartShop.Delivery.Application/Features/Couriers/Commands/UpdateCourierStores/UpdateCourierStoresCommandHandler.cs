using MediatR;
using SmartShop.Delivery.Application.Common.Interfaces;
using SmartShop.Delivery.Domain.Common.Exceptions;
using SmartShop.Delivery.Domain.Interfaces;

namespace SmartShop.Delivery.Application.Features.Couriers.Commands.UpdateCourierStores;

public class UpdateCourierStoresCommandHandler(
    ICourierRepository courierRepository,
    IUnitOfWork unitOfWork)
    : IRequestHandler<UpdateCourierStoresCommand, CourierDto>
{
    public async Task<CourierDto> Handle(UpdateCourierStoresCommand request, CancellationToken ct)
    {
        var courier = await courierRepository.GetByIdAsync(request.CourierId, ct)
            ?? throw new NotFoundException("Courier", request.CourierId);

        // Domain validate: ít nhất 1 chi nhánh, không rỗng, tự distinct.
        courier.ReplaceStores(request.StoreIds);

        await unitOfWork.SaveChangesAsync(ct);

        return CourierDtoMapper.ToDto(courier);
    }
}
