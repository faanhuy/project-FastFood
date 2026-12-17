using FluentAssertions;
using SmartShop.Domain.Common.Exceptions;
using SmartShop.Domain.Entities;
using SmartShop.Domain.Enums;
using Xunit;

namespace SmartShop.Domain.Tests;

public class OrderStatusTransitionTests
{
    // Đi qua đúng đường hợp lệ thay vì set reflection: test này cũng là lưới an toàn cho chính các bước
    // trung gian mà luồng đơn hàng thật đi qua.
    private static Order MakeOrderAt(OrderStatus status)
    {
        var order = Order.Create(Guid.NewGuid());

        foreach (var step in PathTo(status))
            order.UpdateStatus(step);

        return order;
    }

    private static IEnumerable<OrderStatus> PathTo(OrderStatus status) => status switch
    {
        OrderStatus.Pending => [],
        OrderStatus.Confirmed => [OrderStatus.Confirmed],
        OrderStatus.Processing => [OrderStatus.Confirmed, OrderStatus.Processing],
        OrderStatus.Shipped => [OrderStatus.Confirmed, OrderStatus.Processing, OrderStatus.Shipped],
        OrderStatus.Delivered => [OrderStatus.Confirmed, OrderStatus.Processing, OrderStatus.Shipped, OrderStatus.Delivered],
        OrderStatus.Cancelled => [OrderStatus.Cancelled],
        OrderStatus.Returned => [OrderStatus.Confirmed, OrderStatus.Processing, OrderStatus.Shipped, OrderStatus.Delivered, OrderStatus.Returned],
        OrderStatus.Refunded => [OrderStatus.Confirmed, OrderStatus.Processing, OrderStatus.Shipped, OrderStatus.Delivered, OrderStatus.Refunded],
        _ => throw new ArgumentOutOfRangeException(nameof(status), status, null)
    };

    // ── Đi tiến ───────────────────────────────────────────────────────────────

    [Theory]
    [InlineData(OrderStatus.Pending, OrderStatus.Confirmed)]
    [InlineData(OrderStatus.Confirmed, OrderStatus.Processing)]
    [InlineData(OrderStatus.Processing, OrderStatus.Shipped)]
    [InlineData(OrderStatus.Shipped, OrderStatus.Delivered)]
    [InlineData(OrderStatus.Delivered, OrderStatus.Returned)]
    [InlineData(OrderStatus.Delivered, OrderStatus.Refunded)]
    [InlineData(OrderStatus.Returned, OrderStatus.Refunded)]
    public void UpdateStatus_ValidForwardTransition_UpdatesStatus(OrderStatus from, OrderStatus to)
    {
        var order = MakeOrderAt(from);

        order.UpdateStatus(to);

        order.Status.Should().Be(to);
    }

    // ── Hủy ───────────────────────────────────────────────────────────────────

    [Theory]
    [InlineData(OrderStatus.Pending)]
    [InlineData(OrderStatus.Confirmed)]
    [InlineData(OrderStatus.Processing)]
    public void UpdateStatus_ActiveOrderToCancelled_UpdatesStatus(OrderStatus from)
    {
        var order = MakeOrderAt(from);

        order.UpdateStatus(OrderStatus.Cancelled);

        order.Status.Should().Be(OrderStatus.Cancelled);
    }

    // ── Giao thất bại → trả hàng về store ────────────────────────────────────
    // Delivery service đánh dấu Returned sau 3 lần giao thất bại, đơn chưa từng tới tay người nhận
    // nên không đi qua Delivered.

    [Fact]
    public void UpdateStatus_ShippedToReturned_UpdatesStatus()
    {
        var order = MakeOrderAt(OrderStatus.Shipped);

        order.UpdateStatus(OrderStatus.Returned);

        order.Status.Should().Be(OrderStatus.Returned);
    }

    // ── Chuyển không hợp lệ ───────────────────────────────────────────────────

    [Theory]
    [InlineData(OrderStatus.Delivered, OrderStatus.Pending)]
    [InlineData(OrderStatus.Returned, OrderStatus.Delivered)]
    [InlineData(OrderStatus.Processing, OrderStatus.Returned)]
    [InlineData(OrderStatus.Cancelled, OrderStatus.Confirmed)]
    public void UpdateStatus_InvalidTransition_ThrowsConflictException(OrderStatus from, OrderStatus to)
    {
        var order = MakeOrderAt(from);

        var act = () => order.UpdateStatus(to);

        act.Should().Throw<ConflictException>();
    }
}
