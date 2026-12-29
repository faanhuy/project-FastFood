using FluentAssertions;
using Moq;
using SmartShop.Delivery.Application.Common.Interfaces;
using SmartShop.Delivery.Application.Common.Services;
using SmartShop.Delivery.Application.Features.Shipments.Commands.AutoAssignOverdueShipments;
using SmartShop.Delivery.Domain.Entities;
using SmartShop.Delivery.Domain.Interfaces;
using Xunit;

namespace SmartShop.Delivery.Tests.Features;

public class AutoAssignOverdueShipmentsCommandHandlerTests
{
    private readonly Mock<IShipmentRepository> _shipments = new();
    private readonly Mock<ICourierRepository> _couriers = new();
    private readonly Mock<IDriverNotificationRepository> _notifications = new();
    private readonly Mock<IShipmentEventRepository> _events = new();
    private readonly Mock<IOutboxRepository> _outbox = new();
    private readonly Mock<ICoreShipmentStatusSyncService> _coreSync = new();
    private readonly Mock<IUnitOfWork> _unitOfWork = new();

    public AutoAssignOverdueShipmentsCommandHandlerTests()
    {
        _events
            .Setup(r => r.AddAsync(It.IsAny<ShipmentEvent>(), It.IsAny<CancellationToken>()))
            .Returns(Task.CompletedTask);
        _outbox
            .Setup(r => r.AddAsync(It.IsAny<OutboxMessage>(), It.IsAny<CancellationToken>()))
            .Returns(Task.CompletedTask);
        _unitOfWork
            .Setup(u => u.SaveChangesAsync(It.IsAny<CancellationToken>()))
            .ReturnsAsync(1);
    }

    private AutoAssignOverdueShipmentsCommandHandler CreateHandler() => new(
        _shipments.Object,
        _couriers.Object,
        new ShipmentAssignmentService(
            _notifications.Object,
            new ShipmentStatusChangeRecorder(_events.Object, _outbox.Object)),
        _coreSync.Object,
        _unitOfWork.Object);

    private static Shipment CreateShipment(Guid storeId) => Shipment.Create(
        orderId: Guid.NewGuid(),
        storeId: storeId,
        code: "SHP-TEST-" + Guid.NewGuid().ToString("N")[..8],
        recipientName: "Nguyễn Văn A",
        recipientPhone: "0901234567",
        addressLine: "123 Lê Lợi",
        wardName: "Bến Nghé",
        provinceName: "TP. Hồ Chí Minh",
        codExpected: 100_000m);

    private static Courier CreateCourier(Guid storeId, string name) =>
        Courier.Create(Guid.NewGuid(), new[] { storeId }, name, "0901111111", "Wave Alpha");

    [Fact]
    public async Task Handle_MultipleCouriers_AssignsToLeastLoaded()
    {
        var storeId = Guid.NewGuid();
        var shipments = new List<Shipment> { CreateShipment(storeId), CreateShipment(storeId) };
        var busy = CreateCourier(storeId, "Busy");
        var free = CreateCourier(storeId, "Free");

        _shipments
            .Setup(r => r.GetStaleUnassignedAsync(It.IsAny<DateTime>(), 50, It.IsAny<CancellationToken>()))
            .ReturnsAsync(shipments);
        _couriers
            .Setup(r => r.GetByStoreAsync(storeId, It.IsAny<CancellationToken>()))
            .ReturnsAsync(new List<Courier> { busy, free });
        _shipments
            .Setup(r => r.CountActiveByCourierAsync(busy.Id, It.IsAny<CancellationToken>()))
            .ReturnsAsync(4);
        _shipments
            .Setup(r => r.CountActiveByCourierAsync(free.Id, It.IsAny<CancellationToken>()))
            .ReturnsAsync(1);

        var result = await CreateHandler().Handle(
            new AutoAssignOverdueShipmentsCommand(30, 5), default);

        result.Assigned.Should().Be(2);
        result.Skipped.Should().Be(0);
        shipments.Should().OnlyContain(s => s.CourierId == free.Id);
        _unitOfWork.Verify(u => u.SaveChangesAsync(It.IsAny<CancellationToken>()), Times.Exactly(2));
    }

    [Fact]
    public async Task Handle_AllCouriersAtCapacity_Skips()
    {
        var storeId = Guid.NewGuid();
        var shipments = new List<Shipment> { CreateShipment(storeId) };
        var courier = CreateCourier(storeId, "Busy");

        _shipments
            .Setup(r => r.GetStaleUnassignedAsync(It.IsAny<DateTime>(), 50, It.IsAny<CancellationToken>()))
            .ReturnsAsync(shipments);
        _couriers
            .Setup(r => r.GetByStoreAsync(storeId, It.IsAny<CancellationToken>()))
            .ReturnsAsync(new List<Courier> { courier });
        _shipments
            .Setup(r => r.CountActiveByCourierAsync(courier.Id, It.IsAny<CancellationToken>()))
            .ReturnsAsync(5);

        var result = await CreateHandler().Handle(
            new AutoAssignOverdueShipmentsCommand(30, 5), default);

        result.Assigned.Should().Be(0);
        result.Skipped.Should().Be(1);
        shipments[0].CourierId.Should().BeNull();
        _unitOfWork.Verify(u => u.SaveChangesAsync(It.IsAny<CancellationToken>()), Times.Never);
    }

    [Fact]
    public async Task Handle_NoCourierForStore_Skips()
    {
        var storeId = Guid.NewGuid();
        var shipments = new List<Shipment> { CreateShipment(storeId) };

        _shipments
            .Setup(r => r.GetStaleUnassignedAsync(It.IsAny<DateTime>(), 50, It.IsAny<CancellationToken>()))
            .ReturnsAsync(shipments);
        _couriers
            .Setup(r => r.GetByStoreAsync(storeId, It.IsAny<CancellationToken>()))
            .ReturnsAsync(new List<Courier>());

        var result = await CreateHandler().Handle(
            new AutoAssignOverdueShipmentsCommand(30, 5), default);

        result.Assigned.Should().Be(0);
        result.Skipped.Should().Be(1);
    }
}
