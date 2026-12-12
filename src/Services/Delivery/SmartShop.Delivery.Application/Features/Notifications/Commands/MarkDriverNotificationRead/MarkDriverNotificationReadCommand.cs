using MediatR;

namespace SmartShop.Delivery.Application.Features.Notifications.Commands.MarkDriverNotificationRead;

public record MarkDriverNotificationReadCommand(Guid UserId, Guid NotificationId) : IRequest<bool>;
