using MediatR;
using SmartShop.Delivery.Domain.Interfaces;

namespace SmartShop.Delivery.Application.Features.Notifications.Queries.GetDriverNotifications;

public class GetDriverNotificationsQueryHandler(IDriverNotificationRepository repository)
    : IRequestHandler<GetDriverNotificationsQuery, DriverNotificationListDto>
{
    private const int MaxItems = 50;

    public async Task<DriverNotificationListDto> Handle(
        GetDriverNotificationsQuery request, CancellationToken ct)
    {
        var items = await repository.GetByUserIdAsync(request.UserId, MaxItems, ct);
        var unreadCount = await repository.CountUnreadAsync(request.UserId, ct);

        return new DriverNotificationListDto(
            items.Select(DriverNotificationDto.FromEntity).ToList(),
            unreadCount);
    }
}
