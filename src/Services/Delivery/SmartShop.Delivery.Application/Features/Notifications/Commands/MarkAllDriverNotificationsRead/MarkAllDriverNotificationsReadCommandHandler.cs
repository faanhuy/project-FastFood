using MediatR;
using SmartShop.Delivery.Application.Common.Interfaces;
using SmartShop.Delivery.Domain.Interfaces;

namespace SmartShop.Delivery.Application.Features.Notifications.Commands.MarkAllDriverNotificationsRead;

public class MarkAllDriverNotificationsReadCommandHandler(
    IDriverNotificationRepository repository,
    IUnitOfWork unitOfWork)
    : IRequestHandler<MarkAllDriverNotificationsReadCommand, int>
{
    public async Task<int> Handle(MarkAllDriverNotificationsReadCommand request, CancellationToken ct)
    {
        var unread = await repository.GetUnreadByUserIdAsync(request.UserId, ct);
        if (unread.Count == 0) return 0;

        foreach (var notification in unread)
            notification.MarkAsRead();

        await unitOfWork.SaveChangesAsync(ct);
        return unread.Count;
    }
}
