using MediatR;
using Microsoft.Extensions.Logging;
using SmartShop.Application.Common.Interfaces;
using SmartShop.Application.Common.Notifications;
using SmartShop.Application.Interfaces;
using SmartShop.Domain.Events;
using SmartShop.Domain.Interfaces;

namespace SmartShop.Application.Features.Orders.EventHandlers;

/// <summary>
/// Tạo notification trong Core DB + push SignalR khi đặt hàng thành công.
/// </summary>
public class PushOrderPlacedNotificationHandler(
    INotificationHubService hubService,
    INotificationRepository notificationRepository,
    IUnitOfWork unitOfWork,
    ILogger<PushOrderPlacedNotificationHandler> logger) : INotificationHandler<OrderPlacedEvent>
{
    public async Task Handle(OrderPlacedEvent notification, CancellationToken cancellationToken)
    {
        if (!Guid.TryParse(notification.UserId, out var userId))
        {
            logger.LogWarning("Cannot parse UserId for order placed notification. OrderId={OrderId}", notification.OrderId);
            return;
        }

        var orderCode = notification.OrderId.ToString()[..8].ToUpper();
        await OrderRealtimeNotificationHelper.SaveAndPushAsync(
            notificationRepository,
            unitOfWork,
            hubService,
            logger,
            userId,
            notification.OrderId,
            OrderNotificationConstants.OrderPlacedTitleKey,
            OrderNotificationConstants.OrderPlacedBodyKey,
            new
            {
                orderCode,
                totalAmount = notification.TotalPrice.ToString("#,##0", System.Globalization.CultureInfo.GetCultureInfo("vi-VN"))
            },
            cancellationToken);
    }
}
