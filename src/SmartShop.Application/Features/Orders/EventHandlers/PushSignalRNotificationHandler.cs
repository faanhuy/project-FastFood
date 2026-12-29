using MediatR;
using Microsoft.Extensions.Logging;
using SmartShop.Application.Common.Interfaces;
using SmartShop.Application.Common.Notifications;
using SmartShop.Application.Interfaces;
using SmartShop.Domain.Events;
using SmartShop.Domain.Interfaces;

namespace SmartShop.Application.Features.Orders.EventHandlers;

public class PushSignalRNotificationHandler(
    INotificationHubService hubService,
    INotificationRepository notificationRepository,
    IUnitOfWork unitOfWork,
    ILogger<PushSignalRNotificationHandler> logger) : INotificationHandler<OrderStatusChangedEvent>
{
    public async Task Handle(OrderStatusChangedEvent notification, CancellationToken cancellationToken)
    {
        var orderCode = notification.OrderId.ToString()[..8].ToUpper();
        await OrderRealtimeNotificationHelper.SaveAndPushAsync(
            notificationRepository,
            unitOfWork,
            hubService,
            logger,
            notification.UserId,
            notification.OrderId,
            OrderNotificationConstants.OrderStatusChangedTitleKey,
            OrderNotificationConstants.OrderStatusChangedBodyKey,
            new { orderCode, status = notification.NewStatus },
            cancellationToken);
    }
}
