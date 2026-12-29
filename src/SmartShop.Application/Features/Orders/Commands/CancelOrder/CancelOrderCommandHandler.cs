using MediatR;
using SmartShop.Domain.Common.Exceptions;
using SmartShop.Application.Common.Interfaces;
using SmartShop.Application.Interfaces;
using SmartShop.Contracts.Events;
using SmartShop.Domain.Entities;
using SmartShop.Domain.Enums;
using SmartShop.Domain.Interfaces;
using System.Text.Json;

namespace SmartShop.Application.Features.Orders.Commands.CancelOrder;

public class CancelOrderCommandHandler(
    IOrderRepository orderRepository,
    ICouponRepository couponRepository,
    ICouponUsageRepository couponUsageRepository,
    IOrderStockRestorer orderStockRestorer,
    IOutboxRepository outboxRepository,
    IUserRepository userRepository,
    ILoyaltyService loyaltyService,
    IUnitOfWork unitOfWork,
    IOrderNotifyService orderNotifyService)
    : IRequestHandler<CancelOrderCommand>
{
    public async Task Handle(CancelOrderCommand request, CancellationToken cancellationToken)
    {
        var order = await orderRepository.GetByIdWithItemsAsync(request.OrderId, cancellationToken)
            ?? throw new NotFoundException("Order", request.OrderId);

        if (order.UserId != request.UserId)
            throw new UnauthorizedException("error.order_cancel_unauthorized", null);

        if (order.Status != OrderStatus.Pending)
            throw new ConflictException("error.order_cancel_invalid_status", null);

        order.Cancel();

        if (!string.IsNullOrEmpty(order.CouponCode))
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

        await orderStockRestorer.RestoreCoreStockAsync(order, cancellationToken);

        // Publish OrderCancelledIntegrationEvent qua Outbox (Inventory Service consume để release
        // reservation; Notification Service consume để gửi email hủy đơn + đẩy realtime)
        var user = await userRepository.GetByIdAsync(order.UserId, cancellationToken);

        var cancelledIntegrationEvent = new OrderCancelledIntegrationEvent(
            OrderId: order.Id,
            UserId: order.UserId,
            UserEmail: user?.Email,
            UserName: user is null ? null : $"{user.FirstName} {user.LastName}".Trim(),
            OccurredAt: DateTime.UtcNow);

        await outboxRepository.AddAsync(
            OutboxMessage.Create(
                nameof(OrderCancelledIntegrationEvent),
                order.Id.ToString(),
                JsonSerializer.Serialize(cancelledIntegrationEvent),
                DateTime.UtcNow),
            cancellationToken);

        // Hoàn điểm khách đã dùng để thanh toán. Service tự SaveChanges nên huỷ đơn + hoàn điểm
        // cùng một transaction; idempotent theo order nên retry không cộng trùng.
        await loyaltyService.RefundRedeemedPointsAsync(
            order.UserId, order.Id, order.LoyaltyPointsUsed, cancellationToken);

        await unitOfWork.SaveChangesAsync(cancellationToken);

        // HTTP notify trực tiếp đến Notification khi Kafka tắt (cloud free).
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
