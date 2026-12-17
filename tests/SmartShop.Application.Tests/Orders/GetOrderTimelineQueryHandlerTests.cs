using FluentAssertions;
using Moq;
using SmartShop.Application.Features.Orders.Queries.GetOrderTimeline;
using SmartShop.Domain.Entities;
using SmartShop.Domain.Enums;
using SmartShop.Domain.Interfaces;
using Xunit;

namespace SmartShop.Application.Tests.Orders;

public class GetOrderTimelineQueryHandlerTests
{
    private readonly Mock<IOrderRepository> _orders = new();
    private readonly Mock<IOrderStatusHistoryRepository> _history = new();
    private readonly Mock<IReturnRequestRepository> _returns = new();

    private GetOrderTimelineQueryHandler CreateHandler() =>
        new(_orders.Object, _history.Object, _returns.Object);

    private void GivenOrder(Order order)
    {
        _orders
            .Setup(r => r.GetByIdAsync(order.Id, It.IsAny<CancellationToken>()))
            .ReturnsAsync(order);
        _history
            .Setup(r => r.GetByOrderIdAsync(order.Id, It.IsAny<CancellationToken>()))
            .ReturnsAsync(new List<OrderStatusHistory>());
        _returns
            .Setup(r => r.GetByOrderIdAsync(order.Id, It.IsAny<CancellationToken>()))
            .ReturnsAsync((ReturnRequest?)null);
    }

    private static Order DeliveredOrder(Guid userId)
    {
        var order = Order.Create(userId);
        order.UpdateStatus(OrderStatus.Processing);
        order.UpdateStatus(OrderStatus.Shipped);
        order.UpdateStatus(OrderStatus.Delivered);
        order.SetDeliveredAt(DateTime.UtcNow);
        return order;
    }

    [Fact]
    public async Task Handle_CodPaid_AddsCodTimelineEvent()
    {
        var userId = Guid.NewGuid();
        var order = DeliveredOrder(userId);
        order.MarkCodPaid(100_000m, DateTime.UtcNow);
        GivenOrder(order);

        var events = await CreateHandler().Handle(
            new GetOrderTimelineQuery(order.Id, userId, IsAdmin: false), default);

        events.Should().Contain(e => e.EventType == "CodPaid" && e.TitleKey == "timeline.codPaid");
    }

    [Fact]
    public async Task Handle_NotCodPaid_DoesNotAddCodTimelineEvent()
    {
        var userId = Guid.NewGuid();
        var order = DeliveredOrder(userId);
        GivenOrder(order);

        var events = await CreateHandler().Handle(
            new GetOrderTimelineQuery(order.Id, userId, IsAdmin: false), default);

        events.Should().NotContain(e => e.EventType == "CodPaid");
    }

    [Fact]
    public async Task Handle_Customer_DoesNotSeeInternalStatusDescription()
    {
        var userId = Guid.NewGuid();
        var order = Order.Create(userId);
        GivenOrderWithHistory(order, "Delivery SHP-20261214-A1B2C3: Pending -> Assigned");

        var events = await CreateHandler().Handle(
            new GetOrderTimelineQuery(order.Id, userId, IsAdmin: false), default);

        events.Where(e => e.EventType == "StatusChanged")
            .Should().OnlyContain(e => e.Description == null);
    }

    [Fact]
    public async Task Handle_Admin_SeesInternalStatusDescription()
    {
        var userId = Guid.NewGuid();
        var order = Order.Create(userId);
        GivenOrderWithHistory(order, "Delivery SHP-20261214-A1B2C3: Pending -> Assigned");

        var events = await CreateHandler().Handle(
            new GetOrderTimelineQuery(order.Id, userId, IsAdmin: true), default);

        events.Where(e => e.EventType == "StatusChanged")
            .Should().OnlyContain(e => e.Description != null);
    }

    private void GivenOrderWithHistory(Order order, string reason)
    {
        _orders
            .Setup(r => r.GetByIdAsync(order.Id, It.IsAny<CancellationToken>()))
            .ReturnsAsync(order);
        _history
            .Setup(r => r.GetByOrderIdAsync(order.Id, It.IsAny<CancellationToken>()))
            .ReturnsAsync(new List<OrderStatusHistory>
            {
                OrderStatusHistory.Create(
                    order.Id, OrderStatus.Pending, OrderStatus.Confirmed, Guid.NewGuid(), reason),
            });
        _returns
            .Setup(r => r.GetByOrderIdAsync(order.Id, It.IsAny<CancellationToken>()))
            .ReturnsAsync((ReturnRequest?)null);
    }
}
