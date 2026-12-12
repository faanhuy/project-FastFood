using MediatR;
using Microsoft.Extensions.Logging;
using SmartShop.Application.Common.Exceptions;
using SmartShop.Application.Common.Interfaces;
using SmartShop.Application.Features.Orders.Commands.UpdateOrderStatus;
using SmartShop.Application.Interfaces;
using SmartShop.Contracts.Events;
using SmartShop.Domain.Common.Exceptions;
using SmartShop.Domain.Entities;
using SmartShop.Domain.Enums;
using SmartShop.Domain.Events;
using SmartShop.Domain.Interfaces;

namespace SmartShop.Application.Features.Orders.Commands.ApplyShipmentStatus;

/// <summary>
/// Áp trạng thái shipment (Delivery phát qua Kafka) lên <see cref="Order"/>. Idempotent theo EventId (inbox) vì
/// Kafka giao "ít nhất một lần", và chỉ đẩy đơn TIẾN theo thứ tự enum <see cref="OrderStatus"/>: event đến
/// trễ/đến trùng không được lùi trạng thái đã đi xa hơn.
///
/// Order + OrderStatusHistory + InboxMessage lưu trong MỘT lần SaveChanges; sau đó mới phát
/// <see cref="OrderStatusChangedEvent"/> để loyalty/email/SignalR hiện có tự chạy theo trạng thái mới.
/// </summary>
public class ApplyShipmentStatusCommandHandler(
    IOrderRepository orderRepository,
    IInboxMessageRepository inboxRepository,
    IOrderStatusHistoryRepository orderStatusHistoryRepository,
    IReturnRequestRepository returnRequestRepository,
    IUserRepository userRepository,
    IInventoryClient inventoryClient,
    IUnitOfWork unitOfWork,
    IMediator mediator,
    ILogger<ApplyShipmentStatusCommandHandler> logger)
    : IRequestHandler<ApplyShipmentStatusCommand>
{
    public async Task Handle(ApplyShipmentStatusCommand request, CancellationToken cancellationToken)
    {
        var evt = request.Event;

        if (evt.EventId == Guid.Empty)
            throw new InvalidIntegrationEventException("Event has an empty EventId.");
        if (evt.OrderId == Guid.Empty)
            throw new InvalidIntegrationEventException("Event has an empty OrderId.");

        // Message giao lại: event này đã áp rồi → không đọc/ghi gì thêm.
        if (await inboxRepository.ExistsAsync(evt.EventId, cancellationToken))
            return;

        var order = await orderRepository.GetByIdAsync(evt.OrderId, cancellationToken)
            ?? throw new NotFoundException("Order", evt.OrderId);

        var target = MapShipmentStatus(evt.ToStatus);
        var previousStatus = order.Status;

        // Hủy đơn: tái dùng flow admin (hoàn coupon, nhả kho, phát OrderCancelled → Inventory release)
        // thay vì chỉ UpdateStatus. Chỉ các trạng thái domain cho phép hủy mới gọi; đơn đã giao thì bỏ qua.
        if (target == OrderStatus.Cancelled && order.Status != OrderStatus.Cancelled)
        {
            var cancellable = order.Status is OrderStatus.Pending or OrderStatus.Confirmed
                or OrderStatus.Processing or OrderStatus.Shipped;

            if (cancellable)
            {
                await mediator.Send(
                    new UpdateOrderStatusCommand(order.Id, OrderStatus.Cancelled), cancellationToken);
            }
            else
            {
                logger.LogWarning(
                    "Order {OrderId}: status {Status} cannot be cancelled; skipping.",
                    order.Id, order.Status);
            }

            // Flow admin không ghi OrderStatusHistory; giữ timeline cho khách.
            if (order.Status != previousStatus)
            {
                await orderStatusHistoryRepository.AddAsync(
                    OrderStatusHistory.Create(
                        order.Id,
                        previousStatus,
                        order.Status,
                        null,
                        $"Delivery {evt.ShipmentCode}: {evt.FromStatus} -> {evt.ToStatus}"),
                    cancellationToken);
            }

            await inboxRepository.AddAsync(InboxMessage.Create(evt.EventId), cancellationToken);
            await unitOfWork.SaveChangesAsync(cancellationToken);
            return;
        }

        // Guard thứ tự: chỉ tiến, không lùi. Target null (Pending/Failed) = không đổi trạng thái đơn.
        if (target is not null && (int)target.Value > (int)order.Status)
        {
            try
            {
                // Hàng đã rời kho khi ReturnedToStore về: nhảy qua Shipped trước để Shipped → Returned hợp lệ.
                if (target == OrderStatus.Returned && order.Status < OrderStatus.Shipped)
                    order.UpdateStatus(OrderStatus.Shipped);

                order.UpdateStatus(target.Value);
            }
            catch (ConflictException ex)
            {
                // Event mâu thuẫn với trạng thái hiện tại (vd Cancelled khi đơn đã Delivered): bỏ qua,
                // KHÔNG throw để consumer không retry vô hạn. Inbox vẫn ghi để không xử lý lại.
                logger.LogWarning(ex,
                    "Order {OrderId}: cannot apply shipment status {ToStatus} on {CurrentStatus}; skipping.",
                    order.Id, evt.ToStatus, order.Status);
            }
        }

        var statusChanged = order.Status != previousStatus;

        // COD thu được khi giao xong → đánh dấu đã thanh toán, nhưng không đụng Order.Status.
        if (evt.ToStatus == "Delivered" && evt.CodCollected > 0)
            order.MarkCodPaid(evt.CodCollected, DateTime.UtcNow);

        if (statusChanged)
        {
            if (order.Status == OrderStatus.Delivered && order.DeliveredAt == null)
                order.SetDeliveredAt(DateTime.UtcNow);

            await orderStatusHistoryRepository.AddAsync(
                OrderStatusHistory.Create(
                    order.Id,
                    previousStatus,
                    order.Status,
                    null,
                    $"Delivery {evt.ShipmentCode}: {evt.FromStatus} -> {evt.ToStatus}"),
                cancellationToken);
        }

        // Hàng về cửa hàng: tự mở ReturnRequest để admin duyệt qua flow trả hàng có sẵn
        // (ApproveReturnCommandHandler lo hoàn kho + sync Inventory). KHÔNG hoàn kho ở đây để tránh 2 lần.
        // Cùng transaction với Order/history/inbox ở lần SaveChanges bên dưới.
        if (statusChanged && order.Status == OrderStatus.Returned)
        {
            var existingReturnRequest =
                await returnRequestRepository.GetByOrderIdAsync(order.Id, cancellationToken);

            // Unique index trên OrderId: kể cả bản Rejected cũng không tạo bản thứ hai.
            if (existingReturnRequest is null)
            {
                // COD chưa thu tiền thì không có gì để hoàn.
                var refundAmount = order.PaymentStatus == PaymentStatus.Paid ? order.TotalAmount : 0m;

                await returnRequestRepository.AddAsync(
                    ReturnRequest.Create(
                        order.Id,
                        order.UserId,
                        ReturnReason.DeliveryFailed,
                        $"Giao hàng thất bại: hàng đã về cửa hàng (vận đơn {evt.ShipmentCode})",
                        null,
                        refundAmount),
                    cancellationToken);
            }
        }

        // Order + history + inbox cùng một transaction: event đã áp thì inbox phải có, và ngược lại.
        await inboxRepository.AddAsync(InboxMessage.Create(evt.EventId), cancellationToken);
        await unitOfWork.SaveChangesAsync(cancellationToken);

        if (!statusChanged)
            return;

        // Chốt giữ chỗ khi giao xong (giống admin đổi trạng thái): best-effort + idempotent theo orderId,
        // Inventory chập chờn không được làm hỏng trạng thái đơn đã lưu, reservation sẽ reconcile sau.
        if (order.Status == OrderStatus.Delivered)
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

        // Hàng về cửa hàng: đơn chưa giao thành công nên reservation vẫn Reserved → nhả giữ chỗ.
        // Đơn đã Delivered thì reservation đã confirm, release là no-op. Best-effort: Inventory chập chờn
        // không được làm hỏng trạng thái đơn đã lưu, reservation sẽ reconcile sau.
        if (order.Status == OrderStatus.Returned)
        {
            try
            {
                await inventoryClient.ReleaseStockAsync(order.Id, cancellationToken);
                logger.LogInformation("Order {OrderId}: stock reservation RELEASED after return to store.", order.Id);
            }
            catch (Exception ex)
            {
                logger.LogError(ex,
                    "Order {OrderId}: release stock after return failed (reservation stays, will reconcile).",
                    order.Id);
            }
        }

        var user = await userRepository.GetByIdAsync(order.UserId, cancellationToken);
        var userName = user is null ? string.Empty : $"{user.FirstName} {user.LastName}".Trim();

        await mediator.Publish(new OrderStatusChangedEvent(
            OrderId: order.Id,
            UserId: order.UserId,
            UserEmail: user?.Email ?? string.Empty,
            UserName: userName,
            NewStatus: order.Status.ToString()), cancellationToken);
    }

    /// <summary>
    /// Map trạng thái shipment → trạng thái đơn. null = shipment đổi nhưng đơn không cần đổi
    /// (Pending: mới tạo; Failed: còn hẹn giao lại). Chuỗi lạ là message hỏng, không retry.
    /// </summary>
    private static OrderStatus? MapShipmentStatus(string toStatus) => toStatus switch
    {
        "Pending" => null,
        "Assigned" or "PickedUp" => OrderStatus.Processing,
        "OutForDelivery" => OrderStatus.Shipped,
        "Delivered" => OrderStatus.Delivered,
        "Failed" => null,
        "ReturnedToStore" => OrderStatus.Returned,
        "Cancelled" => OrderStatus.Cancelled,
        _ => throw new InvalidIntegrationEventException($"Unknown shipment status '{toStatus}'.")
    };
}
