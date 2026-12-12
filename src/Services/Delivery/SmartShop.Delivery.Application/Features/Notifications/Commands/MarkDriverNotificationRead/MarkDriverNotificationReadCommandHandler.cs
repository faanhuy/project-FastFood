using MediatR;
using SmartShop.Delivery.Application.Common.Interfaces;
using SmartShop.Delivery.Domain.Common.Exceptions;
using SmartShop.Delivery.Domain.Interfaces;

namespace SmartShop.Delivery.Application.Features.Notifications.Commands.MarkDriverNotificationRead;

public class MarkDriverNotificationReadCommandHandler(
    IDriverNotificationRepository repository,
    IUnitOfWork unitOfWork)
    : IRequestHandler<MarkDriverNotificationReadCommand, bool>
{
    public async Task<bool> Handle(MarkDriverNotificationReadCommand request, CancellationToken ct)
    {
        var notification = await repository.GetByIdAsync(request.NotificationId, ct);

        // Không phân biệt "không tồn tại" với "của người khác" để không lộ id.
        if (notification is null || notification.UserId != request.UserId)
            throw new NotFoundException("DriverNotification", request.NotificationId);

        notification.MarkAsRead();
        await unitOfWork.SaveChangesAsync(ct);
        return true;
    }
}
