using FluentAssertions;
using Moq;
using SmartShop.Delivery.Application.Features.Shipments.Queries.GetMyShipmentTracking;
using SmartShop.Delivery.Domain.Common.Exceptions;
using SmartShop.Delivery.Domain.Entities;
using SmartShop.Delivery.Domain.Enums;
using SmartShop.Delivery.Domain.Interfaces;
using Xunit;

namespace SmartShop.Delivery.Tests.Features;

public class GetMyShipmentTrackingQueryHandlerTests
{
    private readonly Mock<IShipmentRepository> _shipments = new();
    private readonly Mock<ICourierRepository> _couriers = new();
    private readonly Mock<IShipmentEventRepository> _events = new();

    private GetMyShipmentTrackingQueryHandler CreateHandler() =>
        new(_shipments.Object, _couriers.Object, _events.Object);

    private static Shipment CreateShipment(Guid? customerUserId) => Shipment.Create(
        orderId: Guid.NewGuid(),
        storeId: Guid.NewGuid(),
        code: "SHP-20261216-A1B2C3",
        recipientName: "Nguyễn Văn A",
        recipientPhone: "0901234567",
        addressLine: "123 Lê Lợi",
        wardName: "Bến Nghé",
        provinceName: "TP. Hồ Chí Minh",
        codExpected: 150_000m,
        customerUserId: customerUserId);

    [Fact]
    public async Task Handle_Owner_ReturnsTrackingWithCourierAndEvents()
    {
        var customerId = Guid.NewGuid();
        var shipment = CreateShipment(customerId);
        var courier = Courier.Create(Guid.NewGuid(), new[] { Guid.NewGuid() }, "Tài xế A", "0912345678", "Wave");
        shipment.Assign(courier.Id);

        _shipments
            .Setup(r => r.GetByOrderIdAsync(shipment.OrderId, It.IsAny<CancellationToken>()))
            .ReturnsAsync(shipment);
        _couriers
            .Setup(r => r.GetByIdAsync(It.IsAny<Guid>(), It.IsAny<CancellationToken>()))
            .ReturnsAsync(courier);
        _events
            .Setup(r => r.GetByShipmentIdAsync(shipment.Id, It.IsAny<CancellationToken>()))
            .ReturnsAsync(new List<ShipmentEvent>
            {
                ShipmentEvent.Create(shipment.Id, ShipmentStatus.Pending, ShipmentStatus.Assigned, "admin", null, null, null),
                ShipmentEvent.Create(shipment.Id, ShipmentStatus.Assigned, ShipmentStatus.PickedUp, "courier", null, null, null),
            });

        var dto = await CreateHandler().Handle(
            new GetMyShipmentTrackingQuery(shipment.OrderId, customerId), default);

        dto.Code.Should().Be(shipment.Code);
        dto.Status.Should().Be("Assigned");
        dto.CourierName.Should().Be("Tài xế A");
        dto.CourierPhone.Should().Be("0912345678");
        dto.Events.Should().HaveCount(2);
        // Timeline luôn cũ → mới.
        dto.Events.Select(e => e.OccurredAt).Should().BeInAscendingOrder();
        dto.Events[0].ToStatus.Should().Be("Assigned");
        dto.Events[1].ToStatus.Should().Be("PickedUp");
    }

    [Fact]
    public async Task Handle_OtherCustomer_ThrowsNotFoundException()
    {
        var shipment = CreateShipment(Guid.NewGuid());
        _shipments
            .Setup(r => r.GetByOrderIdAsync(shipment.OrderId, It.IsAny<CancellationToken>()))
            .ReturnsAsync(shipment);

        var act = () => CreateHandler().Handle(
            new GetMyShipmentTrackingQuery(shipment.OrderId, Guid.NewGuid()), default);

        await act.Should().ThrowAsync<NotFoundException>();
    }

    [Fact]
    public async Task Handle_LegacyShipmentWithoutCustomer_ThrowsNotFoundException()
    {
        var shipment = CreateShipment(customerUserId: null);
        _shipments
            .Setup(r => r.GetByOrderIdAsync(shipment.OrderId, It.IsAny<CancellationToken>()))
            .ReturnsAsync(shipment);

        var act = () => CreateHandler().Handle(
            new GetMyShipmentTrackingQuery(shipment.OrderId, Guid.NewGuid()), default);

        await act.Should().ThrowAsync<NotFoundException>();
    }

    [Fact]
    public async Task Handle_ShipmentNotFound_ThrowsNotFoundException()
    {
        var orderId = Guid.NewGuid();
        _shipments
            .Setup(r => r.GetByOrderIdAsync(orderId, It.IsAny<CancellationToken>()))
            .ReturnsAsync((Shipment?)null);

        var act = () => CreateHandler().Handle(
            new GetMyShipmentTrackingQuery(orderId, Guid.NewGuid()), default);

        await act.Should().ThrowAsync<NotFoundException>();
    }
}
