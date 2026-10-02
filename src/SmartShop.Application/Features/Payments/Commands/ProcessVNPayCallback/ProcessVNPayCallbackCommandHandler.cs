using MediatR;
using Microsoft.Extensions.Logging;
using SmartShop.Application.Common.Interfaces;
using SmartShop.Application.Common.Models;
using SmartShop.Application.Interfaces;
using SmartShop.Contracts.Events;
using SmartShop.Domain.Common.Exceptions;
using SmartShop.Domain.Entities;
using SmartShop.Domain.Enums;
using SmartShop.Domain.Interfaces;
using System.Text.Json;

namespace SmartShop.Application.Features.Payments.Commands.ProcessVNPayCallback;

public class ProcessVNPayCallbackCommandHandler(
    IOrderRepository orderRepository,
    IPaymentGateway paymentGateway,
    IOutboxRepository outboxRepository,
    IUserRepository userRepository,  
    IUnitOfWork unitOfWork,
     IInventoryClient inventoryClient,
    ILogger<ProcessVNPayCallbackCommandHandler> logger) : IRequestHandler<ProcessVNPayCallbackCommand, ApiResponse<bool>>
{
    public async Task<ApiResponse<bool>> Handle(ProcessVNPayCallbackCommand command, CancellationToken ct)
    {
        var callbackResult = paymentGateway.ProcessCallback(command.QueryParams);

        var txnRef = callbackResult.OrderId; // vnp_TxnRef = orderId_timestamp hoặc orderId (backward compat)
        var rawOrderId = txnRef.Contains('_') ? txnRef[..txnRef.LastIndexOf('_')] : txnRef;

        if (!Guid.TryParse(rawOrderId, out var orderId))
            throw new NotFoundException(nameof(Domain.Entities.Order), rawOrderId);

        var order = await orderRepository.GetByIdAsync(orderId, ct)
            ?? throw new NotFoundException(nameof(Domain.Entities.Order), orderId);

        // Idempotency: skip nếu đã Paid, hoặc đã Failed + callback cũng Failed (tránh ghi DB thừa)
        if (order.PaymentStatus == PaymentStatus.Paid)
            return ApiResponse<bool>.Ok(true);

        if (order.PaymentStatus == PaymentStatus.Failed && !callbackResult.IsSuccess)
            return ApiResponse<bool>.Ok(false);

        // Publish Payment*IntegrationEvent qua Outbox (Notification Service consume các event này;
        // Inventory Service cố ý bỏ qua PaymentFailed: đơn chưa bị hủy và khách có thể thanh toán lại,
        // nên chỗ đã giữ chỉ được nhả khi đơn bị hủy)
        var user = await userRepository.GetByIdAsync(order.UserId, ct);
        var userEmail = user?.Email;
        var userName = user is null ? null : $"{user.FirstName} {user.LastName}".Trim();

        OutboxMessage outboxMessage;
        if (callbackResult.IsSuccess)
        {
            var vnTz = TimeZoneInfo.FindSystemTimeZoneById("SE Asia Standard Time");
            order.MarkAsPaid(callbackResult.TransactionId,
                TimeZoneInfo.ConvertTimeFromUtc(DateTime.UtcNow, vnTz));

            var completedEvent = new PaymentCompletedIntegrationEvent(
                OrderId: order.Id,
                UserId: order.UserId,
                UserEmail: userEmail,
                UserName: userName,
                TransactionId: callbackResult.TransactionId,
                Amount: order.TotalAmount,
                Method: "VNPay",
                OccurredAt: DateTime.UtcNow);

            outboxMessage = OutboxMessage.Create(
                nameof(PaymentCompletedIntegrationEvent), order.Id.ToString(),
                JsonSerializer.Serialize(completedEvent), DateTime.UtcNow);
        }
        else
        {
            order.MarkPaymentFailed();

            var failedEvent = new PaymentFailedIntegrationEvent(
                OrderId: order.Id,
                UserId: order.UserId,
                UserEmail: userEmail,
                UserName: userName,
                Reason: "VNPay callback reported failure",
                OccurredAt: DateTime.UtcNow);

            outboxMessage = OutboxMessage.Create(
                nameof(PaymentFailedIntegrationEvent), order.Id.ToString(),
                JsonSerializer.Serialize(failedEvent), DateTime.UtcNow);
        }

        await outboxRepository.AddAsync(outboxMessage, ct);
        await unitOfWork.SaveChangesAsync(ct);

        // ── [T3: Confirm] chốt giữ chỗ sau khi đã trả tiền ─────────────
        // Best-effort + idempotent (ConfirmStock theo orderId): nếu Inventory chập chờn, đơn VẪN Paid,
        // reservation vẫn còn — một job confirm-lại/hoặc consume PaymentCompleted sẽ chốt sau.
        if (callbackResult.IsSuccess)
        {
            try
            {
                await inventoryClient.ConfirmStockAsync(order.Id, ct);
                logger.LogInformation("Saga {OrderId}: stock CONFIRMED after payment.", order.Id);
            }
            catch (Exception ex)
            {
                logger.LogError(ex, "Saga {OrderId}: confirm stock failed (reservation stays, will reconcile).", order.Id);
            }
        }

        return ApiResponse<bool>.Ok(callbackResult.IsSuccess);
    }
}
