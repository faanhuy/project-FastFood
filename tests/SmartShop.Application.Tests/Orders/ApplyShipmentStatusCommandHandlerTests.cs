using FluentAssertions;
using MediatR;
using Microsoft.Extensions.Logging.Abstractions;
using Moq;
using SmartShop.Application.Common.Exceptions;
using SmartShop.Application.Common.Interfaces;
using SmartShop.Application.Features.Orders;
using SmartShop.Application.Features.Orders.Commands.ApplyShipmentStatus;
using SmartShop.Application.Features.Orders.Commands.UpdateOrderStatus;
using SmartShop.Application.Interfaces;
using SmartShop.Contracts.Events;
using SmartShop.Domain.Common.Exceptions;
using SmartShop.Domain.Entities;
using SmartShop.Domain.Enums;
using SmartShop.Domain.Events;
using SmartShop.Domain.Interfaces;
using Xunit;

namespace SmartShop.Application.Tests.Orders;

public class ApplyShipmentStatusCommandHandlerTests
{
    private readonly Mock<IOrderRepository> _orderRepo = new();
    private readonly Mock<IInboxMessageRepository> _inboxRepo = new();
    private readonly Mock<IOrderStatusHistoryRepository> _historyRepo = new();
    private readonly Mock<IReturnRequestRepository> _returnRequestRepo = new();
    private readonly Mock<IUserRepository> _userRepo = new();
    private readonly Mock<IInventoryClient> _inventoryClient = new();
    private readonly Mock<IUnitOfWork> _uow = new();
    private readonly Mock<IMediator> _mediator = new();

    public ApplyShipmentStatusCommandHandlerTests()
    {
        _inboxRepo
            .Setup(r => r.ExistsAsync(It.IsAny<Guid>(), It.IsAny<CancellationToken>()))
            .ReturnsAsync(false);
        _uow
            .Setup(u => u.SaveChangesAsync(It.IsAny<CancellationToken>()))
            .ReturnsAsync(1);
        _mediator
            .Setup(m => m.Publish(It.IsAny<OrderStatusChangedEvent>(), It.IsAny<CancellationToken>()))
            .Returns(Task.CompletedTask);
        // Mặc định: flow hủy không làm gì (test nào cần thì override).
        _mediator
            .Setup(m => m.Send(It.IsAny<UpdateOrderStatusCommand>(), It.IsAny<CancellationToken>()))
            .ReturnsAsync((OrderDto?)null);
        _inventoryClient
            .Setup(c => c.ConfirmStockAsync(It.IsAny<Guid>(), It.IsAny<CancellationToken>()))
            .Returns(Task.CompletedTask);
        _inventoryClient
            .Setup(c => c.ReleaseStockAsync(It.IsAny<Guid>(), It.IsAny<CancellationToken>()))
            .Returns(Task.CompletedTask);
    }

    private ApplyShipmentStatusCommandHandler CreateHandler() =>
        new(_orderRepo.Object, _inboxRepo.Object, _historyRepo.Object, _returnRequestRepo.Object,
            _userRepo.Object, _inventoryClient.Object, _uow.Object, _mediator.Object,
            NullLogger<ApplyShipmentStatusCommandHandler>.Instance);

    /// <summary>Order đi qua đúng các trạng thái hợp lệ của domain (không set private setter từ test).</summary>
    private static Order OrderWithStatus(Guid userId, params OrderStatus[] path)
    {
        var order = Order.Create(userId);
        foreach (var status in path)
            order.UpdateStatus(status);
        return order;
    }

    private static ShipmentStatusChangedIntegrationEvent Event(
        Guid orderId, string toStatus, Guid? eventId = null, string fromStatus = "Pending",
        decimal codCollected = 0m) =>
        new(
            EventId: eventId ?? Guid.NewGuid(),
            ShipmentId: Guid.NewGuid(),
            OrderId: orderId,
            ShipmentCode: "SHP-20261214-ABC123",
            FromStatus: fromStatus,
            ToStatus: toStatus,
            AttemptCount: 0,
            CodExpected: 0m,
            CodCollected: codCollected,
            FailureReason: null,
            ProofImageUrl: null,
            OccurredAt: DateTime.UtcNow);

    private void GivenOrder(Order order) =>
        _orderRepo
            .Setup(r => r.GetByIdAsync(order.Id, It.IsAny<CancellationToken>()))
            .ReturnsAsync(order);

    private void VerifyInboxAndSave(int times)
    {
        _inboxRepo.Verify(
            r => r.AddAsync(It.IsAny<InboxMessage>(), It.IsAny<CancellationToken>()),
            Times.Exactly(times));
        _uow.Verify(
            u => u.SaveChangesAsync(It.IsAny<CancellationToken>()),
            Times.Exactly(times));
    }

    [Fact]
    public async Task Handle_EventAlreadyProcessed_DoesNotLoadOrderOrSave()
    {
        var eventId = Guid.NewGuid();
        var order = OrderWithStatus(Guid.NewGuid(), OrderStatus.Processing);
        GivenOrder(order);
        _inboxRepo
            .Setup(r => r.ExistsAsync(eventId, It.IsAny<CancellationToken>()))
            .ReturnsAsync(true);

        await CreateHandler().Handle(
            new ApplyShipmentStatusCommand(Event(order.Id, "OutForDelivery", eventId)), default);

        _orderRepo.Verify(r => r.GetByIdAsync(It.IsAny<Guid>(), It.IsAny<CancellationToken>()), Times.Never);
        VerifyInboxAndSave(0);
    }

    [Fact]
    public async Task Handle_OutForDelivery_FromProcessing_BecomesShipped()
    {
        var order = OrderWithStatus(Guid.NewGuid(), OrderStatus.Processing);
        GivenOrder(order);
        var evt = Event(order.Id, "OutForDelivery", fromStatus: "PickedUp");

        await CreateHandler().Handle(new ApplyShipmentStatusCommand(evt), default);

        order.Status.Should().Be(OrderStatus.Shipped);
        _historyRepo.Verify(
            r => r.AddAsync(
                It.Is<OrderStatusHistory>(h =>
                    h.OrderId == order.Id &&
                    h.FromStatus == OrderStatus.Processing &&
                    h.ToStatus == OrderStatus.Shipped),
                It.IsAny<CancellationToken>()),
            Times.Once);
        _inboxRepo.Verify(
            r => r.AddAsync(It.Is<InboxMessage>(m => m.Id == evt.EventId), It.IsAny<CancellationToken>()),
            Times.Once);
        VerifyInboxAndSave(1);
    }

    [Fact]
    public async Task Handle_Delivered_SetsDeliveredAt_ConfirmsStock_PublishesEvent()
    {
        var user = User.Create("an@example.com", "hash", "An", "Nguyen");
        var order = OrderWithStatus(user.Id, OrderStatus.Processing, OrderStatus.Shipped);
        GivenOrder(order);
        _userRepo
            .Setup(r => r.GetByIdAsync(user.Id, It.IsAny<CancellationToken>()))
            .ReturnsAsync(user);

        await CreateHandler().Handle(
            new ApplyShipmentStatusCommand(Event(order.Id, "Delivered", fromStatus: "OutForDelivery")), default);

        order.Status.Should().Be(OrderStatus.Delivered);
        order.DeliveredAt.Should().NotBeNull();
        _inventoryClient.Verify(
            c => c.ConfirmStockAsync(order.Id, It.IsAny<CancellationToken>()), Times.Once);
        _mediator.Verify(
            m => m.Publish(
                It.Is<OrderStatusChangedEvent>(e =>
                    e.OrderId == order.Id &&
                    e.UserId == user.Id &&
                    e.UserEmail == user.Email &&
                    e.NewStatus == "Delivered"),
                It.IsAny<CancellationToken>()),
            Times.Once);
        VerifyInboxAndSave(1);
    }

    [Fact]
    public async Task Handle_DeliveredWithCod_MarksPaymentPaidWithoutChangingStatus()
    {
        var order = OrderWithStatus(Guid.NewGuid(), OrderStatus.Processing, OrderStatus.Shipped);
        GivenOrder(order);

        await CreateHandler().Handle(
            new ApplyShipmentStatusCommand(
                Event(order.Id, "Delivered", fromStatus: "OutForDelivery", codCollected: 120_000m)),
            default);

        order.Status.Should().Be(OrderStatus.Delivered);
        order.PaymentStatus.Should().Be(PaymentStatus.Paid);
        order.PaidAt.Should().NotBeNull();
        order.VnpayTransactionId.Should().StartWith("COD-");
    }

    [Fact]
    public async Task Handle_DeliveredWithoutCod_KeepsPaymentPending()
    {
        var order = OrderWithStatus(Guid.NewGuid(), OrderStatus.Processing, OrderStatus.Shipped);
        GivenOrder(order);

        await CreateHandler().Handle(
            new ApplyShipmentStatusCommand(Event(order.Id, "Delivered", fromStatus: "OutForDelivery")),
            default);

        order.Status.Should().Be(OrderStatus.Delivered);
        order.PaymentStatus.Should().Be(PaymentStatus.Pending);
    }

    [Fact]
    public async Task Handle_OutOfOrderEvent_DoesNotMoveStatusBackwards_ButRecordsInbox()
    {
        var order = OrderWithStatus(
            Guid.NewGuid(), OrderStatus.Processing, OrderStatus.Shipped, OrderStatus.Delivered);
        GivenOrder(order);

        await CreateHandler().Handle(
            new ApplyShipmentStatusCommand(Event(order.Id, "OutForDelivery")), default);

        order.Status.Should().Be(OrderStatus.Delivered);
        _historyRepo.Verify(
            r => r.AddAsync(It.IsAny<OrderStatusHistory>(), It.IsAny<CancellationToken>()), Times.Never);
        _mediator.Verify(
            m => m.Publish(It.IsAny<OrderStatusChangedEvent>(), It.IsAny<CancellationToken>()), Times.Never);
        _inventoryClient.Verify(
            c => c.ConfirmStockAsync(It.IsAny<Guid>(), It.IsAny<CancellationToken>()), Times.Never);
        VerifyInboxAndSave(1);
    }

    [Fact]
    public async Task Handle_Failed_KeepsStatus_ButRecordsInbox()
    {
        var order = OrderWithStatus(Guid.NewGuid(), OrderStatus.Processing);
        GivenOrder(order);

        await CreateHandler().Handle(
            new ApplyShipmentStatusCommand(Event(order.Id, "Failed", fromStatus: "OutForDelivery")), default);

        order.Status.Should().Be(OrderStatus.Processing);
        _historyRepo.Verify(
            r => r.AddAsync(It.IsAny<OrderStatusHistory>(), It.IsAny<CancellationToken>()), Times.Never);
        _mediator.Verify(
            m => m.Publish(It.IsAny<OrderStatusChangedEvent>(), It.IsAny<CancellationToken>()), Times.Never);
        VerifyInboxAndSave(1);
    }

    [Fact]
    public async Task Handle_ReturnedToStore_FromProcessing_BecomesReturnedThroughShipped()
    {
        var order = OrderWithStatus(Guid.NewGuid(), OrderStatus.Processing);
        GivenOrder(order);

        await CreateHandler().Handle(
            new ApplyShipmentStatusCommand(Event(order.Id, "ReturnedToStore", fromStatus: "Failed")), default);

        // Processing → Shipped → Returned: domain chỉ cho Shipped → Returned nên handler phải nhảy qua Shipped.
        order.Status.Should().Be(OrderStatus.Returned);
        _historyRepo.Verify(
            r => r.AddAsync(
                It.Is<OrderStatusHistory>(h =>
                    h.OrderId == order.Id &&
                    h.FromStatus == OrderStatus.Processing &&
                    h.ToStatus == OrderStatus.Returned),
                It.IsAny<CancellationToken>()),
            Times.Once);
        VerifyInboxAndSave(1);
    }

    [Fact]
    public async Task Handle_ReturnedToStore_CreatesReturnRequestAndReleasesStock()
    {
        var order = OrderWithStatus(Guid.NewGuid(), OrderStatus.Processing, OrderStatus.Shipped);
        GivenOrder(order);

        await CreateHandler().Handle(
            new ApplyShipmentStatusCommand(Event(order.Id, "ReturnedToStore", fromStatus: "Failed")), default);

        order.Status.Should().Be(OrderStatus.Returned);
        _returnRequestRepo.Verify(
            r => r.AddAsync(
                It.Is<ReturnRequest>(rr =>
                    rr.OrderId == order.Id &&
                    rr.UserId == order.UserId &&
                    rr.Reason == ReturnReason.DeliveryFailed &&
                    rr.Status == ReturnStatus.Pending &&
                    rr.RefundAmount == 0m),
                It.IsAny<CancellationToken>()),
            Times.Once);
        _inventoryClient.Verify(
            c => c.ReleaseStockAsync(order.Id, It.IsAny<CancellationToken>()), Times.Once);
        VerifyInboxAndSave(1);
    }

    [Fact]
    public async Task Handle_ReturnedToStore_PaidOrder_SetsRefundToTotalAmount()
    {
        var order = OrderWithStatus(Guid.NewGuid(), OrderStatus.Processing, OrderStatus.Shipped);
        order.AddItem(OrderItem.Create(order.Id, Guid.NewGuid(), "Laptop", 1, 500m));
        order.MarkCodPaid(order.TotalAmount, DateTime.UtcNow);
        GivenOrder(order);

        await CreateHandler().Handle(
            new ApplyShipmentStatusCommand(Event(order.Id, "ReturnedToStore", fromStatus: "Failed")), default);

        order.PaymentStatus.Should().Be(PaymentStatus.Paid);
        _returnRequestRepo.Verify(
            r => r.AddAsync(
                It.Is<ReturnRequest>(rr =>
                    rr.RefundAmount == order.TotalAmount && rr.RefundAmount == 500m),
                It.IsAny<CancellationToken>()),
            Times.Once);
    }

    [Fact]
    public async Task Handle_ReturnedToStore_ExistingReturnRequest_DoesNotCreateAnother()
    {
        var order = OrderWithStatus(Guid.NewGuid(), OrderStatus.Processing, OrderStatus.Shipped);
        GivenOrder(order);
        _returnRequestRepo
            .Setup(r => r.GetByOrderIdAsync(order.Id, It.IsAny<CancellationToken>()))
            .ReturnsAsync(ReturnRequest.Create(
                order.Id, order.UserId, ReturnReason.Defective, "old request", null, 0m));

        await CreateHandler().Handle(
            new ApplyShipmentStatusCommand(Event(order.Id, "ReturnedToStore", fromStatus: "Failed")), default);

        // Unique index trên OrderId: kể cả bản Rejected cũng không được tạo bản thứ hai.
        _returnRequestRepo.Verify(
            r => r.AddAsync(It.IsAny<ReturnRequest>(), It.IsAny<CancellationToken>()), Times.Never);
    }

    [Fact]
    public async Task Handle_ReturnedToStore_DuplicateMessage_DoesNotCreateReturnRequestOrReleaseStock()
    {
        var eventId = Guid.NewGuid();
        var order = OrderWithStatus(Guid.NewGuid(), OrderStatus.Processing, OrderStatus.Shipped);
        GivenOrder(order);
        _inboxRepo
            .Setup(r => r.ExistsAsync(eventId, It.IsAny<CancellationToken>()))
            .ReturnsAsync(true);

        await CreateHandler().Handle(
            new ApplyShipmentStatusCommand(
                Event(order.Id, "ReturnedToStore", eventId, fromStatus: "Failed")), default);

        _returnRequestRepo.Verify(
            r => r.GetByOrderIdAsync(It.IsAny<Guid>(), It.IsAny<CancellationToken>()), Times.Never);
        _returnRequestRepo.Verify(
            r => r.AddAsync(It.IsAny<ReturnRequest>(), It.IsAny<CancellationToken>()), Times.Never);
        _inventoryClient.Verify(
            c => c.ReleaseStockAsync(It.IsAny<Guid>(), It.IsAny<CancellationToken>()), Times.Never);
        VerifyInboxAndSave(0);
    }

    [Fact]
    public async Task Handle_Cancelled_FromProcessing_BecomesCancelled()
    {
        var order = OrderWithStatus(Guid.NewGuid(), OrderStatus.Processing);
        GivenOrder(order);
        // Mô phỏng flow hủy thật: UpdateOrderStatusCommand đổi trạng thái entity.
        _mediator
            .Setup(m => m.Send(It.IsAny<UpdateOrderStatusCommand>(), It.IsAny<CancellationToken>()))
            .Callback<IRequest<OrderDto>, CancellationToken>((request, _) =>
            {
                if (request is UpdateOrderStatusCommand cmd) order.UpdateStatus(cmd.NewStatus);
            })
            .ReturnsAsync((OrderDto?)null);

        await CreateHandler().Handle(
            new ApplyShipmentStatusCommand(Event(order.Id, "Cancelled")), default);

        order.Status.Should().Be(OrderStatus.Cancelled);
        _mediator.Verify(
            m => m.Send(
                It.Is<UpdateOrderStatusCommand>(c =>
                    c.OrderId == order.Id && c.NewStatus == OrderStatus.Cancelled),
                It.IsAny<CancellationToken>()),
            Times.Once);
        VerifyInboxAndSave(1);
    }

    [Fact]
    public async Task Handle_UnknownShipmentStatus_ThrowsInvalidIntegrationEvent()
    {
        var order = OrderWithStatus(Guid.NewGuid(), OrderStatus.Processing);
        GivenOrder(order);

        var act = () => CreateHandler().Handle(
            new ApplyShipmentStatusCommand(Event(order.Id, "Teleported")), default);

        await act.Should().ThrowAsync<InvalidIntegrationEventException>();
        VerifyInboxAndSave(0);
    }

    [Fact]
    public async Task Handle_EmptyOrderId_ThrowsInvalidIntegrationEvent()
    {
        var act = () => CreateHandler().Handle(
            new ApplyShipmentStatusCommand(Event(Guid.Empty, "OutForDelivery")), default);

        await act.Should().ThrowAsync<InvalidIntegrationEventException>();
        _orderRepo.Verify(r => r.GetByIdAsync(It.IsAny<Guid>(), It.IsAny<CancellationToken>()), Times.Never);
        VerifyInboxAndSave(0);
    }

    [Fact]
    public async Task Handle_EmptyEventId_ThrowsInvalidIntegrationEvent()
    {
        var order = OrderWithStatus(Guid.NewGuid(), OrderStatus.Processing);
        GivenOrder(order);

        var act = () => CreateHandler().Handle(
            new ApplyShipmentStatusCommand(Event(order.Id, "OutForDelivery", Guid.Empty)), default);

        await act.Should().ThrowAsync<InvalidIntegrationEventException>();
        VerifyInboxAndSave(0);
    }

    [Fact]
    public async Task Handle_ConflictingTransition_IsCaughtWithoutThrowing_AndStillRecordsInbox()
    {
        // Cancelled khi đơn đã Delivered: rank 6 > 5 nên guard thứ tự cho qua, nhưng domain chặn
        // Delivered → Cancelled (phải đi luồng trả hàng). Handler phải nuốt conflict để không retry vô hạn.
        var order = OrderWithStatus(
            Guid.NewGuid(), OrderStatus.Processing, OrderStatus.Shipped, OrderStatus.Delivered);
        GivenOrder(order);

        var act = () => CreateHandler().Handle(
            new ApplyShipmentStatusCommand(Event(order.Id, "Cancelled")), default);

        await act.Should().NotThrowAsync();
        order.Status.Should().Be(OrderStatus.Delivered);
        _historyRepo.Verify(
            r => r.AddAsync(It.IsAny<OrderStatusHistory>(), It.IsAny<CancellationToken>()), Times.Never);
        VerifyInboxAndSave(1);
    }

    [Fact]
    public async Task Handle_OrderNotFound_ThrowsNotFoundException()
    {
        _orderRepo
            .Setup(r => r.GetByIdAsync(It.IsAny<Guid>(), It.IsAny<CancellationToken>()))
            .ReturnsAsync((Order?)null);

        var act = () => CreateHandler().Handle(
            new ApplyShipmentStatusCommand(Event(Guid.NewGuid(), "OutForDelivery")), default);

        await act.Should().ThrowAsync<SmartShop.Domain.Common.Exceptions.NotFoundException>();
        VerifyInboxAndSave(0);
    }
}
