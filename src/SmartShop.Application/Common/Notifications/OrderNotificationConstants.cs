namespace SmartShop.Application.Common.Notifications;

public static class OrderNotificationConstants
{
    public const string OrderStatusUpdatedHubEvent = "OrderStatusUpdated";

    public const string OrderPlacedTitleKey = "notification.orderPlacedTitle";
    public const string OrderPlacedBodyKey = "notification.orderPlacedBody";

    public const string OrderStatusChangedTitleKey = "notification.orderStatusChangedTitle";
    public const string OrderStatusChangedBodyKey = "notification.orderStatusChangedBody";
}
