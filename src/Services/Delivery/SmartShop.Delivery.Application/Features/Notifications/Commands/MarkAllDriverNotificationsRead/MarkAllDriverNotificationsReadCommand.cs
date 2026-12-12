using MediatR;

namespace SmartShop.Delivery.Application.Features.Notifications.Commands.MarkAllDriverNotificationsRead;

public record MarkAllDriverNotificationsReadCommand(Guid UserId) : IRequest<int>;
