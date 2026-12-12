using MediatR;

namespace SmartShop.Application.Features.Orders.Commands.ConfirmBankTransferPayment;

/// <summary>
/// Admin xác nhận đã nhận tiền chuyển khoản cho đơn BankTransfer:
/// đánh dấu đã thanh toán và đưa đơn sang Delivery để gán shipper.
/// </summary>
public record ConfirmBankTransferPaymentCommand(Guid OrderId) : IRequest;
