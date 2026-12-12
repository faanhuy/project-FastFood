using MediatR;

namespace SmartShop.Delivery.Application.Features.Notifications.Queries.GetDriverNotifications;

public record GetDriverNotificationsQuery(Guid UserId) : IRequest<DriverNotificationListDto>;
