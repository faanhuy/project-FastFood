using System.Text.Json;
using FluentAssertions;
using Moq;
using SmartShop.Contracts.Events;
using SmartShop.Delivery.Application.Common.Interfaces;
using SmartShop.Delivery.Application.Common.Services;
using SmartShop.Delivery.Application.Features.Shipments.Commands.AssignShipment;
using SmartShop.Delivery.Domain.Common.Exceptions;
using SmartShop.Delivery.Domain.Entities;
using SmartShop.Delivery.Domain.Enums;
using SmartShop.Delivery.Domain.Interfaces;
using Xunit;

namespace SmartShop.Delivery.Tests.Features;

public class AssignShipmentCommandHandlerTests
{
    private static readonly JsonSerializerOptions ConsumerOptions = new(JsonSerializerDefaults.Web);

    private readonly Mock<IShipmentRepository> _shipments = new();
    private readonly Mock<ICourierRepository> _couriers = new();
    private readonly Mock<IDriverNotificationRepository> _notifications = new();
    private readonly Mock<IOutboxRepository> _outbox = new();
    private readonly Mock<IShipmentEventRepository> _events = new();
    private readonly Mock<ICoreShipmentStatusSyncService> _coreSync = new();
    private readonly Mock<IUnitOfWork> _unitOfWork = new();

    private readonly List<ShipmentEvent> _recordedEvents = new();
    private readonly List<OutboxMessage> _recordedOutbox = new();
    private readonly List<DriverNotification> _recordedNotifications = new();

    public AssignShipmentCommandHandlerTests()
    {
        // Recorder là class THẬT; chỉ mock repository để bắt được event/outbox nó ghi.
        _events
            .Setup(r => r.AddAsync(It.IsAny<ShipmentEvent>(), It.IsAny<CancellationToken>()))
            .Callback<ShipmentEvent, CancellationToken>((e, _) => _recordedEvents.Add(e))
            .Returns(Task.CompletedTask);
        _outbox
            .Setup(r => r.AddAsync(It.IsAny<OutboxMessage>(), It.IsAny<CancellationToken>()))
            .Callback<OutboxMessage, CancellationToken>((m, _) => _recordedOutbox.Add(m))
            .Returns(Task.CompletedTask);
        _notifications
            .Setup(r => r.AddAsync(It.IsAny<DriverNotification>(), It.IsAny<CancellationToken>()))
            .Callback<DriverNotification, CancellationToken>((n, _) => _recordedNotifications.Add(n))
            .Returns(Task.CompletedTask);
    }

    private AssignShipmentCommandHandler CreateHandler() => new(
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
        code: "SHP-20261214-0001",
        recipientName: "Nguyễn Văn A",
        recipientPhone: "0901234567",
        addressLine: "123 Lê Lợi",
        wardName: "Bến Nghé",
        provinceName: "TP. Hồ Chí Minh",
        codExpected: 150_000m);

    private static Courier CreateCourier(Guid storeId) =>
        Courier.Create(Guid.NewGuid(), new[] { storeId }, "Trần Văn B", "0901111111", "Wave Alpha");

    [Fact]
    public async Task Handle_PendingShipment_AssignsAndRecordsEventAndOutbox()
    {
        var shipment = CreateShipment();
        var courier = CreateCourier(shipment.StoreId);
        _shipments
            .Setup(r => r.GetByIdAsync(shipment.Id, It.IsAny<CancellationToken>()))
            .ReturnsAsync(shipment);
        _couriers
            .Setup(r => r.GetByIdAsync(courier.Id, It.IsAny<CancellationToken>()))
            .ReturnsAsync(courier);

        var dto = await CreateHandler().Handle(new AssignShipmentCommand(shipment.Id, courier.Id), default);

        dto.Status.Should().Be(nameof(ShipmentStatus.Assigned));
        dto.CourierId.Should().Be(courier.Id);
        shipment.Status.Should().Be(ShipmentStatus.Assigned);

        _recordedEvents.Should().ContainSingle();
        _recordedEvents[0].ShipmentId.Should().Be(shipment.Id);
        _recordedEvents[0].FromStatus.Should().Be(ShipmentStatus.Pending);
        _recordedEvents[0].ToStatus.Should().Be(ShipmentStatus.Assigned);
        _recordedEvents[0].Actor.Should().Be("admin");

        _recordedOutbox.Should().ContainSingle();
        _recordedOutbox[0].EventType.Should().Be(nameof(ShipmentStatusChangedIntegrationEvent));
        _recordedOutbox[0].AggregateKey.Should().Be(shipment.OrderId.ToString());

        var payload = JsonSerializer.Deserialize<ShipmentStatusChangedIntegrationEvent>(
            _recordedOutbox[0].Payload, ConsumerOptions);
        payload.Should().NotBeNull();
        payload!.EventId.Should().NotBeEmpty();
        payload.ShipmentId.Should().Be(shipment.Id);
        payload.OrderId.Should().Be(shipment.OrderId);
        payload.FromStatus.Should().Be("Pending");
        payload.ToStatus.Should().Be("Assigned");

        // Thông báo cho đúng user của tài xế, cùng transaction với shipment.
        _recordedNotifications.Should().ContainSingle();
        var notification = _recordedNotifications[0];
        notification.UserId.Should().Be(courier.UserId);
        notification.ShipmentId.Should().Be(shipment.Id);
        notification.OrderId.Should().Be(shipment.OrderId);
        notification.TitleKey.Should().Be("notification.shipmentAssignedTitle");
        notification.MessageKey.Should().Be("notification.shipmentAssignedBody");
        notification.ParamsJson.Should().Contain(shipment.Code);

        _unitOfWork.Verify(u => u.SaveChangesAsync(It.IsAny<CancellationToken>()), Times.Once());
    }

    [Fact]
    public async Task Handle_ShipmentNotFound_ThrowsNotFoundWithoutSaving()
    {
        var shipmentId = Guid.NewGuid();
        _shipments
            .Setup(r => r.GetByIdAsync(shipmentId, It.IsAny<CancellationToken>()))
            .ReturnsAsync((Shipment?)null);

        var act = () => CreateHandler().Handle(new AssignShipmentCommand(shipmentId, Guid.NewGuid()), default);

        await act.Should().ThrowAsync<NotFoundException>();
        _recordedOutbox.Should().BeEmpty();
        _recordedNotifications.Should().BeEmpty();
        _unitOfWork.Verify(u => u.SaveChangesAsync(It.IsAny<CancellationToken>()), Times.Never());
    }

    [Fact]
    public async Task Handle_CourierNotFound_ThrowsNotFound()
    {
        var shipment = CreateShipment();
        _shipments
            .Setup(r => r.GetByIdAsync(shipment.Id, It.IsAny<CancellationToken>()))
            .ReturnsAsync(shipment);
        _couriers
            .Setup(r => r.GetByIdAsync(It.IsAny<Guid>(), It.IsAny<CancellationToken>()))
            .ReturnsAsync((Courier?)null);

        var act = () => CreateHandler().Handle(new AssignShipmentCommand(shipment.Id, Guid.NewGuid()), default);

        var ex = await act.Should().ThrowAsync<NotFoundException>();
        ex.Which.EntityName.Should().Be("Courier");
        _unitOfWork.Verify(u => u.SaveChangesAsync(It.IsAny<CancellationToken>()), Times.Never());
    }

    [Fact]
    public async Task Handle_CourierFromAnotherStore_ThrowsConflict()
    {
        var shipment = CreateShipment();
        var courier = CreateCourier(Guid.NewGuid());   // store khác
        _shipments
            .Setup(r => r.GetByIdAsync(shipment.Id, It.IsAny<CancellationToken>()))
            .ReturnsAsync(shipment);
        _couriers
            .Setup(r => r.GetByIdAsync(courier.Id, It.IsAny<CancellationToken>()))
            .ReturnsAsync(courier);

        var act = () => CreateHandler().Handle(new AssignShipmentCommand(shipment.Id, courier.Id), default);

        var ex = await act.Should().ThrowAsync<ConflictException>();
        ex.Which.MessageKey.Should().Be("error.delivery_courier_wrong_store");
        ex.Which.Params.Should().ContainKey("courierStoreIds").WhoseValue.Should().Be(string.Join(",", courier.StoreIds));
        ex.Which.Params.Should().ContainKey("shipmentStoreId").WhoseValue.Should().Be(shipment.StoreId.ToString());

        _unitOfWork.Verify(u => u.SaveChangesAsync(It.IsAny<CancellationToken>()), Times.Never());
    }

    [Fact]
    public async Task Handle_AlreadyPickedUp_ThrowsInvalidTransitionWithoutRecording()
    {
        var shipment = CreateShipment();
        var courier = CreateCourier(shipment.StoreId);
        shipment.Assign(courier.Id);
        shipment.MarkPickedUp();

        _shipments
            .Setup(r => r.GetByIdAsync(shipment.Id, It.IsAny<CancellationToken>()))
            .ReturnsAsync(shipment);
        _couriers
            .Setup(r => r.GetByIdAsync(courier.Id, It.IsAny<CancellationToken>()))
            .ReturnsAsync(courier);

        var act = () => CreateHandler().Handle(new AssignShipmentCommand(shipment.Id, courier.Id), default);

        var ex = await act.Should().ThrowAsync<ConflictException>();
        ex.Which.MessageKey.Should().Be("error.delivery_shipment_invalid_transition");
        _recordedEvents.Should().BeEmpty();
        _recordedOutbox.Should().BeEmpty();
        _recordedNotifications.Should().BeEmpty();
        _unitOfWork.Verify(u => u.SaveChangesAsync(It.IsAny<CancellationToken>()), Times.Never());
    }
}
