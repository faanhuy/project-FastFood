using FluentAssertions;
using Moq;
using SmartShop.Delivery.Application.Common.Interfaces;
using SmartShop.Delivery.Application.Common.Services;
using SmartShop.Delivery.Application.Features.Shipments.Commands.ClaimShipment;
using SmartShop.Delivery.Domain.Common.Exceptions;
using SmartShop.Delivery.Domain.Entities;
using SmartShop.Delivery.Domain.Enums;
using SmartShop.Delivery.Domain.Interfaces;
using Xunit;

namespace SmartShop.Delivery.Tests.Features;

public class ClaimShipmentCommandHandlerTests
{
    private readonly Mock<IShipmentRepository> _shipments = new();
    private readonly Mock<ICourierRepository> _couriers = new();
    private readonly Mock<IDriverNotificationRepository> _notifications = new();
    private readonly Mock<IShipmentEventRepository> _events = new();
    private readonly Mock<IOutboxRepository> _outbox = new();
    private readonly Mock<ICoreShipmentStatusSyncService> _coreSync = new();
    private readonly Mock<IUnitOfWork> _unitOfWork = new();

    public ClaimShipmentCommandHandlerTests()
    {
        _events
            .Setup(r => r.AddAsync(It.IsAny<ShipmentEvent>(), It.IsAny<CancellationToken>()))
            .Returns(Task.CompletedTask);
        _outbox
            .Setup(r => r.AddAsync(It.IsAny<OutboxMessage>(), It.IsAny<CancellationToken>()))
            .Returns(Task.CompletedTask);
    }

    private ClaimShipmentCommandHandler CreateHandler() => new(
        _shipments.Object,
        _couriers.Object,
        new ShipmentAssignmentService(
            _notifications.Object,
            new ShipmentStatusChangeRecorder(_events.Object, _outbox.Object)),
        _coreSync.Object,
        _unitOfWork.Object);

    private static Shipment CreateShipment(Guid? storeId = null) => Shipment.Create(
        orderId: Guid.NewGuid(),
        storeId: storeId ?? Guid.NewGuid(),
        code: "SHP-20261218-0001",
        recipientName: "Nguyễn Văn A",
        recipientPhone: "0901234567",
        addressLine: "123 Lê Lợi",
        wardName: "Bến Nghé",
        provinceName: "TP. Hồ Chí Minh",
        codExpected: 150_000m);

    private static Courier CreateCourier(Guid storeId) =>
        Courier.Create(Guid.NewGuid(), new[] { storeId }, "Trần Văn B", "0901111111", "Wave Alpha");

    [Fact]
    public async Task Handle_AvailableShipment_ClaimsWithoutNotifyingCourier()
    {
        var shipment = CreateShipment();
        shipment.CreatedAt = DateTime.UtcNow.AddMinutes(-5);
        var courier = CreateCourier(shipment.StoreId);

        _shipments.Setup(r => r.GetByIdAsync(shipment.Id, It.IsAny<CancellationToken>()))
            .ReturnsAsync(shipment);
        _couriers.Setup(r => r.GetByUserIdAsync(courier.UserId, It.IsAny<CancellationToken>()))
            .ReturnsAsync(courier);
        _unitOfWork.Setup(u => u.SaveChangesAsync(It.IsAny<CancellationToken>())).ReturnsAsync(1);

        var dto = await CreateHandler().Handle(
            new ClaimShipmentCommand(courier.UserId, shipment.Id, 30), default);

        dto.CourierId.Should().Be(courier.Id);
        shipment.Status.Should().Be(ShipmentStatus.Assigned);
        _notifications.Verify(
            r => r.AddAsync(It.IsAny<DriverNotification>(), It.IsAny<CancellationToken>()),
            Times.Never);
        _events.Verify(
            r => r.AddAsync(It.IsAny<ShipmentEvent>(), It.IsAny<CancellationToken>()),
            Times.Once);
        _unitOfWork.Verify(u => u.SaveChangesAsync(It.IsAny<CancellationToken>()), Times.Once);
    }

    [Fact]
    public async Task Handle_OverdueShipment_ThrowsExpired()
    {
        var shipment = CreateShipment();
        shipment.CreatedAt = DateTime.UtcNow.AddMinutes(-31);
        var courier = CreateCourier(shipment.StoreId);

        _shipments.Setup(r => r.GetByIdAsync(shipment.Id, It.IsAny<CancellationToken>()))
            .ReturnsAsync(shipment);
        _couriers.Setup(r => r.GetByUserIdAsync(courier.UserId, It.IsAny<CancellationToken>()))
            .ReturnsAsync(courier);

        var act = () => CreateHandler().Handle(
            new ClaimShipmentCommand(courier.UserId, shipment.Id, 30), default);

        var ex = await act.Should().ThrowAsync<ConflictException>();
        ex.Which.MessageKey.Should().Be("error.delivery_shipment_expired");
        _unitOfWork.Verify(u => u.SaveChangesAsync(It.IsAny<CancellationToken>()), Times.Never);
    }

    [Fact]
    public async Task Handle_AlreadyAssigned_ThrowsTaken()
    {
        var shipment = CreateShipment();
        shipment.CreatedAt = DateTime.UtcNow.AddMinutes(-5);
        shipment.Assign(Guid.NewGuid());
        var courier = CreateCourier(shipment.StoreId);

        _shipments.Setup(r => r.GetByIdAsync(shipment.Id, It.IsAny<CancellationToken>()))
            .ReturnsAsync(shipment);
        _couriers.Setup(r => r.GetByUserIdAsync(courier.UserId, It.IsAny<CancellationToken>()))
            .ReturnsAsync(courier);

        var act = () => CreateHandler().Handle(
            new ClaimShipmentCommand(courier.UserId, shipment.Id, 30), default);

        var ex = await act.Should().ThrowAsync<ConflictException>();
        ex.Which.MessageKey.Should().Be("error.delivery_shipment_taken");
    }

    [Fact]
    public async Task Handle_CourierFromAnotherStore_ThrowsWrongStore()
    {
        var shipment = CreateShipment();
        shipment.CreatedAt = DateTime.UtcNow.AddMinutes(-5);
        var courier = CreateCourier(Guid.NewGuid());

        _shipments.Setup(r => r.GetByIdAsync(shipment.Id, It.IsAny<CancellationToken>()))
            .ReturnsAsync(shipment);
        _couriers.Setup(r => r.GetByUserIdAsync(courier.UserId, It.IsAny<CancellationToken>()))
            .ReturnsAsync(courier);

        var act = () => CreateHandler().Handle(
            new ClaimShipmentCommand(courier.UserId, shipment.Id, 30), default);

        var ex = await act.Should().ThrowAsync<ConflictException>();
        ex.Which.MessageKey.Should().Be("error.delivery_courier_wrong_store");
        _unitOfWork.Verify(u => u.SaveChangesAsync(It.IsAny<CancellationToken>()), Times.Never);
    }
}
