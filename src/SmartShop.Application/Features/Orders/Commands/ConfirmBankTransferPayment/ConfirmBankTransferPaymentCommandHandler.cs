using MediatR;
using SmartShop.Application.Common.Utilities;
using SmartShop.Application.Interfaces;
using SmartShop.Domain.Common.Exceptions;
using SmartShop.Domain.Enums;
using SmartShop.Domain.Interfaces;

namespace SmartShop.Application.Features.Orders.Commands.ConfirmBankTransferPayment;

public class ConfirmBankTransferPaymentCommandHandler(
    IOrderRepository orderRepository,
    IOutboxRepository outboxRepository,
    IUnitOfWork unitOfWork)
    : IRequestHandler<ConfirmBankTransferPaymentCommand>
{
    public async Task Handle(ConfirmBankTransferPaymentCommand request, CancellationToken cancellationToken)
    {
        var order = await orderRepository.GetByIdWithItemsAsync(request.OrderId, cancellationToken)
            ?? throw new NotFoundException("Order", request.OrderId);

        if (order.PaymentMethod != PaymentMethod.BankTransfer)
            throw new ConflictException("Đơn hàng không phải thanh toán chuyển khoản ngân hàng.");

        // Idempotent: bấm lại / retry sau khi đã xác nhận thì không tạo thêm vận đơn hay giao dịch.
        if (order.PaymentStatus == PaymentStatus.Paid)
            return;

        if (order.Status is OrderStatus.Cancelled or OrderStatus.Returned or OrderStatus.Refunded)
            throw new ConflictException("error.order_cancel_invalid_status", null);

        order.MarkAsPaid($"BANK-{order.Id:N}", VietnamTime.Now);

        await OrderReadyForDeliveryOutbox.EnqueueAsync(
            outboxRepository, order,
            order.StoreId ?? throw new ConflictException("Đơn hàng chưa có chi nhánh giao."),
            codAmount: 0m,
            order.ShippingWard?.Name, order.ShippingProvince?.Name, cancellationToken);

        await unitOfWork.SaveChangesAsync(cancellationToken);
    }
}
