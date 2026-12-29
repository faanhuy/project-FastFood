using MediatR;
using Microsoft.Extensions.Logging;
using SmartShop.Application.Common.Interfaces;
using SmartShop.Application.Features.Common;
using SmartShop.Application.Interfaces;
using SmartShop.Contracts.Events;
using SmartShop.Domain.Common.Exceptions;
using SmartShop.Domain.Entities;
using SmartShop.Domain.Enums;
using SmartShop.Domain.Events;
using SmartShop.Domain.Interfaces;
using System.Text.Json;

namespace SmartShop.Application.Features.Orders.Commands.BulkUpdateOrders;

public class BulkUpdateOrdersCommandHandler(
    IOrderRepository repository,
    IOrderStockRestorer orderStockRestorer,
    IInventoryClient inventoryClient,
    IOutboxRepository outboxRepository,
    IUserRepository userRepository,
    IUnitOfWork unitOfWork,
    IMediator mediator,
    ILogger<BulkUpdateOrdersCommandHandler> logger,
    IOrderNotifyService orderNotifyService)
    : IRequestHandler<BulkUpdateOrdersCommand, BulkActionResult>
{
    public async Task<BulkActionResult> Handle(BulkUpdateOrdersCommand request, CancellationToken cancellationToken)
    {
        // Max 100 items per batch
        if (request.OrderIds.Count > 100)
            throw new ConflictException("error.bulk_max_items", null);

        var orders = await repository.GetByIdsAsync(request.OrderIds, cancellationToken);
        var errors = new List<BulkItemError>();
        var succeeded = 0;
        var deliveredIds = new List<Guid>();
        var changedOrders = new List<(Order Order, OrderStatus NewStatus)>();

        foreach (var id in request.OrderIds)
        {
            var order = orders.FirstOrDefault(o => o.Id == id);
            if (order is null)
            {
                errors.Add(new BulkItemError(id, "Order not found"));
                continue;
            }

            try
            {
                switch (request.Action.ToLowerInvariant())
                {
                    case "confirm":
                        order.UpdateStatus(OrderStatus.Confirmed);
                        changedOrders.Add((order, OrderStatus.Confirmed));
                        succeeded++;
                        break;
                    case "ship":
                        order.UpdateStatus(OrderStatus.Shipped);
                        changedOrders.Add((order, OrderStatus.Shipped));
                        succeeded++;
                        break;
                    case "deliver":
                        order.UpdateStatus(OrderStatus.Delivered);
                        order.SetDeliveredAt(DateTime.UtcNow);
                        deliveredIds.Add(order.Id);
                        changedOrders.Add((order, OrderStatus.Delivered));
                        succeeded++;
                        break;
                    case "cancel":
                        // Cancel() tự chặn đơn đã Shipped/Delivered → tới đây đơn chắc chắn còn pre-shipped,
                        // reservation vẫn Reserved nên trả tồn Core + nhả giữ chỗ là hợp lệ.
                        order.Cancel();
                        await ReleaseStockForCancelledAsync(order, cancellationToken);
                        changedOrders.Add((order, OrderStatus.Cancelled));
                        succeeded++;
                        break;
                    default:
                        errors.Add(new BulkItemError(id, $"Unknown action: {request.Action}"));
                        break;
                }
            }
            catch (Exception ex)
            {
                errors.Add(new BulkItemError(id, ex.Message));
            }
        }

        await unitOfWork.SaveChangesAsync(cancellationToken);

        // Phát sự kiện sau khi đã lưu để loyalty/email/SignalR xử lý như đổi trạng thái đơn lẻ.
        foreach (var (order, newStatus) in changedOrders)
        {
            try
            {
                var user = await userRepository.GetByIdAsync(order.UserId, cancellationToken);
                await mediator.Publish(new OrderStatusChangedEvent(
                    order.Id,
                    order.UserId,
                    user?.Email ?? string.Empty,
                    user is null ? string.Empty : $"{user.FirstName} {user.LastName}".Trim(),
                    newStatus.ToString()), cancellationToken);

                // HTTP notify trực tiếp đến Notification khi Kafka tắt (cloud free) — chỉ khi hủy đơn.
                if (newStatus == OrderStatus.Cancelled)
                {
                    await orderNotifyService.NotifyAsync(
                        userId: order.UserId,
                        eventType: nameof(OrderCancelledIntegrationEvent),
                        titleKey: "notification.orderCancelledTitle",
                        messageKey: "notification.orderCancelledBody",
                        paramsJson: null,
                        orderId: order.Id,
                        userEmail: user?.Email,
                        userName: user is null ? null : $"{user.FirstName} {user.LastName}".Trim(),
                        ct: cancellationToken);
                }
            }
            catch (Exception ex)
            {
                logger.LogError(ex, "Bulk update {OrderId}: publish status event failed.", order.Id);
            }
        }

        // Chốt giữ chỗ cho các đơn vừa chuyển sang Delivered (cùng cơ chế UpdateOrderStatusCommandHandler).
        // Best-effort + idempotent theo orderId: Inventory lỗi không làm hỏng trạng thái đã lưu.
        foreach (var deliveredId in deliveredIds)
        {
            try
            {
                await inventoryClient.ConfirmStockAsync(deliveredId, cancellationToken);
            }
            catch (Exception ex)
            {
                logger.LogError(ex,
                    "Bulk deliver {OrderId}: confirm stock failed (reservation stays, will reconcile).",
                    deliveredId);
            }
        }

        return new BulkActionResult(succeeded, errors.Count, errors);
    }

    // Trả tồn Core + phát OrderCancelledIntegrationEvent qua Outbox để Inventory release reservation.
    private async Task ReleaseStockForCancelledAsync(Order order, CancellationToken ct)
    {
        await orderStockRestorer.RestoreCoreStockAsync(order, ct);

        var user = await userRepository.GetByIdAsync(order.UserId, ct);
        var cancelledEvent = new OrderCancelledIntegrationEvent(
            OrderId: order.Id,
            UserId: order.UserId,
            UserEmail: user?.Email,
            UserName: user is null ? null : $"{user.FirstName} {user.LastName}".Trim(),
            OccurredAt: DateTime.UtcNow);

        await outboxRepository.AddAsync(
            OutboxMessage.Create(
                nameof(OrderCancelledIntegrationEvent),
                order.Id.ToString(),
                JsonSerializer.Serialize(cancelledEvent),
                DateTime.UtcNow),
            ct);
    }
}
