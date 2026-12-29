using MediatR;
using Microsoft.Extensions.Logging;
using SmartShop.Application.Common.Interfaces;
using SmartShop.Application.Interfaces;
using SmartShop.Contracts.Events;
using SmartShop.Domain.Common.Exceptions;
using SmartShop.Domain.Entities;
using SmartShop.Domain.Enums;
using SmartShop.Domain.Events;
using SmartShop.Domain.Interfaces;
using System.Text.Json;

namespace SmartShop.Application.Features.Orders.Commands.UpdateOrderStatus;

public class UpdateOrderStatusCommandHandler(
    IOrderRepository orderRepository,
    ICouponRepository couponRepository,
    ICouponUsageRepository couponUsageRepository,
    IUserRepository userRepository,
    ILoyaltyService loyaltyService,
    IOrderStockRestorer orderStockRestorer,
    IInventoryClient inventoryClient,
    IOutboxRepository outboxRepository,
    IUnitOfWork unitOfWork,
    IMediator mediator,
    ILogger<UpdateOrderStatusCommandHandler> logger,
    IOrderNotifyService orderNotifyService,
    IDeliveryDispatchService deliveryDispatchService)
    : IRequestHandler<UpdateOrderStatusCommand, OrderDto>
{
    public async Task<OrderDto> Handle(UpdateOrderStatusCommand request, CancellationToken cancellationToken)
    {
        var order = await orderRepository.GetByIdWithItemsAsync(request.OrderId, cancellationToken)
            ?? throw new NotFoundException("Order", request.OrderId);

        var previousStatus = order.Status;

        // Returned/Refunded chỉ được tạo bởi luồng trả hàng/hoàn tiền (nhập lại kho + hoàn tiền đúng chỗ).
        if (request.NewStatus is OrderStatus.Returned or OrderStatus.Refunded)
            throw new ConflictException("error.order_status_transition_invalid", null);

        // Load user một lần, dùng cho cả integration event (hủy đơn) lẫn domain event (notification).
        var user = await userRepository.GetByIdAsync(order.UserId, cancellationToken);

        var isCancelling = request.NewStatus == OrderStatus.Cancelled
            && previousStatus != OrderStatus.Cancelled;

        // Hoàn lại coupon khi admin chuyển sang Cancelled
        if (isCancelling && !string.IsNullOrEmpty(order.CouponCode))
        {
            var coupon = await couponRepository.GetByCodeAsync(order.CouponCode, cancellationToken);
            if (coupon is not null)
            {
                coupon.Refund();
                couponRepository.Update(coupon);
            }

            var usage = await couponUsageRepository.GetByOrderIdAsync(order.Id, cancellationToken);
            if (usage is not null)
                couponUsageRepository.Delete(usage);
        }

        // Nhả giữ chỗ khi admin hủy đơn CHƯA giao thành công (Pending/Confirmed/Processing/Shipped): trả tồn
        // Core + phát OrderCancelledIntegrationEvent để Inventory release reservation (ReleaseStock chỉ nhả
        // reservation đang Reserved, đơn đã Confirmed sẽ bỏ qua nên an toàn cho mọi hình thức thanh toán).
        // Đơn Delivered không hủy được (domain chặn), phải đi qua luồng trả hàng.
        if (isCancelling && IsNotDelivered(previousStatus))
        {
            await orderStockRestorer.RestoreCoreStockAsync(order, cancellationToken);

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
                cancellationToken);
        }

        order.UpdateStatus(request.NewStatus);

        // Set DeliveredAt when status changes to Delivered
        if (request.NewStatus == OrderStatus.Delivered && order.DeliveredAt == null)
        {
            order.SetDeliveredAt(DateTime.UtcNow);
        }

        // Đơn trả trước: chỉ đưa sang Delivery khi đã thanh toán và admin chuyển đơn
        // sang bước xử lý/giao hàng. COD đã có shipment từ lúc đặt nên bỏ qua.
        Contracts.Events.OrderReadyForDeliveryIntegrationEvent? readyForDeliveryEvent = null;
        if (order.PaymentMethod != PaymentMethod.COD
            && order.PaymentStatus == PaymentStatus.Paid
            && request.NewStatus is OrderStatus.Confirmed or OrderStatus.Processing
            && previousStatus is OrderStatus.Pending or OrderStatus.Confirmed)
        {
            readyForDeliveryEvent = await OrderReadyForDeliveryOutbox.EnqueueAsync(
                outboxRepository, order,
                order.StoreId ?? throw new ConflictException("Đơn hàng chưa có chi nhánh giao."),
                0m, order.ShippingWard?.Name, order.ShippingProvince?.Name, cancellationToken);
        }

        await unitOfWork.SaveChangesAsync(cancellationToken);

        // HTTP dispatch trực tiếp đến Delivery khi Kafka tắt (cloud free) để tạo vận đơn.
        if (readyForDeliveryEvent is not null)
        {
            await deliveryDispatchService.DispatchOrderAsync(
                new DeliveryDispatchRequest(
                    readyForDeliveryEvent.EventId,
                    readyForDeliveryEvent.OrderId,
                    readyForDeliveryEvent.UserId,
                    readyForDeliveryEvent.StoreId,
                    readyForDeliveryEvent.OrderCode,
                    readyForDeliveryEvent.CodAmount,
                    readyForDeliveryEvent.RecipientName,
                    readyForDeliveryEvent.RecipientPhone,
                    readyForDeliveryEvent.AddressLine,
                    readyForDeliveryEvent.WardName,
                    readyForDeliveryEvent.ProvinceName,
                    readyForDeliveryEvent.ItemCount,
                    readyForDeliveryEvent.TotalAmount,
                    readyForDeliveryEvent.OccurredAt),
                cancellationToken);
        }

        // HTTP notify trực tiếp đến Notification khi Kafka tắt (cloud free) — chỉ khi hủy đơn.
        if (isCancelling)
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

        // Chốt giữ chỗ khi giao hàng: COD không có callback thanh toán nên đây là lúc hàng thật sự
        // rời kho được cam kết (giảm cả "đang giữ" lẫn tồn vật lý). VNPay đã confirm lúc trả tiền —
        // ConfirmStock idempotent nên gọi lại chỉ là no-op. Best-effort + idempotent (theo orderId):
        // Inventory chập chờn không được làm hỏng trạng thái đơn đã lưu, reservation sẽ reconcile sau.
        if (request.NewStatus == OrderStatus.Delivered && previousStatus != OrderStatus.Delivered)
        {
            try
            {
                await inventoryClient.ConfirmStockAsync(order.Id, cancellationToken);
                logger.LogInformation("Order {OrderId}: stock CONFIRMED on delivery.", order.Id);
            }
            catch (Exception ex)
            {
                logger.LogError(ex,
                    "Order {OrderId}: confirm stock on delivery failed (reservation stays, will reconcile).",
                    order.Id);
            }
        }

        // Hoàn lại điểm loyalty khi đơn đã giao bị chuyển sang Cancelled/Refunded/Returned
        if (previousStatus == OrderStatus.Delivered &&
            request.NewStatus != OrderStatus.Delivered)
        {
            await loyaltyService.ReversePointsForOrderAsync(order.UserId, order.Id, cancellationToken);
        }

        // Admin huỷ đơn trước khi giao → trả lại điểm khách đã dùng để thanh toán.
        if (request.NewStatus == OrderStatus.Cancelled &&
            previousStatus != OrderStatus.Cancelled &&
            previousStatus != OrderStatus.Delivered)
        {
            await loyaltyService.RefundRedeemedPointsAsync(
                order.UserId, order.Id, order.LoyaltyPointsUsed, cancellationToken);
        }

        // Publish event for email + SignalR notification
        if (user is not null)
        {
            await mediator.Publish(new OrderStatusChangedEvent(
                OrderId: order.Id,
                UserId: user.Id,
                UserEmail: user.Email,
                UserName: $"{user.FirstName} {user.LastName}".Trim(),
                NewStatus: order.Status.ToString()), cancellationToken);
        }

        return new OrderDto
        {
            Id              = order.Id,
            UserId          = order.UserId,
            Status          = order.Status.ToString(),
            TotalAmount     = order.TotalAmount,
            ShippingAddress = string.Join(", ", new[] { order.ShippingStreet, order.ShippingWard?.Name, order.ShippingProvince?.Name }.Where(s => !string.IsNullOrWhiteSpace(s))),
            Notes           = order.Notes,
            PaymentMethod   = order.PaymentMethod.ToString(),
            PaymentStatus   = order.PaymentStatus.ToString(),
            PaidAt          = order.PaidAt,
            VnpayTransactionId = order.VnpayTransactionId,
            Items           = order.Items.Select(i => new OrderItemDto
            {
                ProductId   = i.ProductId,
                ProductName = i.ProductName,
                Quantity    = i.Quantity,
                UnitPrice   = i.UnitPrice,
                SubTotal    = i.SubTotal
            }).ToList(),
            CreatedAt = order.CreatedAt
        };
    }

    // Chưa giao thành công — giữ chỗ còn ở trạng thái Reserved (chỉ chốt khi Delivered) nên hủy thì nhả được.
    private static bool IsNotDelivered(OrderStatus status) =>
        status is OrderStatus.Pending or OrderStatus.Confirmed or OrderStatus.Processing or OrderStatus.Shipped;
}
