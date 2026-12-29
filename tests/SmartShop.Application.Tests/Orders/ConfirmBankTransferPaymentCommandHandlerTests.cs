using FluentAssertions;
using Moq;
using SmartShop.Application.Common.Interfaces;
using SmartShop.Application.Features.Orders.Commands.ConfirmBankTransferPayment;
using SmartShop.Application.Interfaces;
using SmartShop.Domain.Common.Exceptions;
using SmartShop.Domain.Entities;
using SmartShop.Domain.Enums;
using SmartShop.Domain.Interfaces;
using Xunit;

namespace SmartShop.Application.Tests.Orders;

public class ConfirmBankTransferPaymentCommandHandlerTests
{
    private readonly Mock<IOrderRepository> _orders = new();
    private readonly Mock<IOutboxRepository> _outbox = new();
    private readonly Mock<IUnitOfWork> _uow = new();
    private readonly Mock<IDeliveryDispatchService> _deliveryDispatch = new();

    private ConfirmBankTransferPaymentCommandHandler CreateHandler() =>
        new(_orders.Object, _outbox.Object, _uow.Object, _deliveryDispatch.Object);

    private static Order CreateOrder(PaymentMethod method = PaymentMethod.BankTransfer)
    {
        var order = Order.Create(Guid.NewGuid());
        order.SetStoreId(Guid.NewGuid());
        order.SetPaymentMethod(method);
        order.SetRecipient("Nguyễn Văn A", "0901234567");
        return order;
    }

    [Fact]
    public async Task Handle_BankTransferPending_MarksPaidAndEnqueuesShipment()
    {
        var order = CreateOrder();
        _orders.Setup(r => r.GetByIdWithItemsAsync(order.Id, It.IsAny<CancellationToken>()))
            .ReturnsAsync(order);
        _uow.Setup(u => u.SaveChangesAsync(It.IsAny<CancellationToken>())).ReturnsAsync(1);

        await CreateHandler().Handle(new ConfirmBankTransferPaymentCommand(order.Id), default);

        order.PaymentStatus.Should().Be(PaymentStatus.Paid);
        _outbox.Verify(o => o.AddAsync(It.IsAny<OutboxMessage>(), It.IsAny<CancellationToken>()), Times.Once);
        _uow.Verify(u => u.SaveChangesAsync(It.IsAny<CancellationToken>()), Times.Once);
    }

    [Fact]
    public async Task Handle_NotBankTransfer_ThrowsConflict()
    {
        var order = CreateOrder(PaymentMethod.COD);
        _orders.Setup(r => r.GetByIdWithItemsAsync(order.Id, It.IsAny<CancellationToken>()))
            .ReturnsAsync(order);

        var act = () => CreateHandler().Handle(new ConfirmBankTransferPaymentCommand(order.Id), default);

        await act.Should().ThrowAsync<ConflictException>();
        _outbox.Verify(o => o.AddAsync(It.IsAny<OutboxMessage>(), It.IsAny<CancellationToken>()), Times.Never);
    }

    [Fact]
    public async Task Handle_AlreadyPaid_IsIdempotent()
    {
        var order = CreateOrder();
        order.MarkAsPaid("BANK-x", DateTime.UtcNow);
        _orders.Setup(r => r.GetByIdWithItemsAsync(order.Id, It.IsAny<CancellationToken>()))
            .ReturnsAsync(order);

        await CreateHandler().Handle(new ConfirmBankTransferPaymentCommand(order.Id), default);

        _outbox.Verify(o => o.AddAsync(It.IsAny<OutboxMessage>(), It.IsAny<CancellationToken>()), Times.Never);
        _uow.Verify(u => u.SaveChangesAsync(It.IsAny<CancellationToken>()), Times.Never);
    }
}
