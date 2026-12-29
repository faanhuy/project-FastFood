using System.Text.Json;
using Microsoft.Extensions.Logging;
using SmartShop.Application.Common.Interfaces;
using SmartShop.Application.Interfaces;
using SmartShop.Domain.Entities;
using SmartShop.Domain.Interfaces;

namespace SmartShop.Application.Common.Notifications;

public static class OrderRealtimeNotificationHelper
{
    public static async Task SaveAndPushAsync(
        INotificationRepository notificationRepository,
        IUnitOfWork unitOfWork,
        INotificationHubService hubService,
        ILogger logger,
        Guid userId,
        Guid orderId,
        string titleKey,
        string messageKey,
        object @params,
        CancellationToken cancellationToken)
    {
        try
        {
            var paramsJson = JsonSerializer.Serialize(@params);

            var dbNotification = Notification.Create(
                userId: userId,
                titleKey: titleKey,
                messageKey: messageKey,
                paramsJson: paramsJson,
                orderId: orderId);

            await notificationRepository.AddAsync(dbNotification, cancellationToken);
            await unitOfWork.SaveChangesAsync(cancellationToken);

            var payload = new
            {
                NotificationId = dbNotification.Id,
                TitleKey = titleKey,
                MessageKey = messageKey,
                Params = paramsJson,
                OrderId = orderId
            };

            await hubService.SendToUserAsync(
                userId.ToString(),
                OrderNotificationConstants.OrderStatusUpdatedHubEvent,
                payload,
                cancellationToken);
        }
        catch (Exception ex)
        {
            logger.LogWarning(ex, "Push SignalR notification cho đơn hàng {OrderId} thất bại.", orderId);
        }
    }
}
