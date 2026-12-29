using System.Text.Json;
using FluentAssertions;
using Moq;
using SmartShop.Contracts.Events;
using SmartShop.Delivery.Application.Common.Interfaces;
using SmartShop.Delivery.Application.Common.Services;
using SmartShop.Delivery.Application.Features.Shipments.Commands.UpdateShipmentStatus;
using SmartShop.Delivery.Domain.Common.Exceptions;
using SmartShop.Delivery.Domain.Entities;
using SmartShop.Delivery.Domain.Enums;
using SmartShop.Delivery.Domain.Interfaces;
using Xunit;

namespace SmartShop.Delivery.Tests.Features;

public class UpdateShipmentStatusCommandHandlerTests
{
    private static readonly JsonSerializerOptions ConsumerOptions = new(JsonSerializerDefaults.Web);

    // Cố định để shipment được gán và mock courier luôn trỏ về cùng một hồ sơ tài xế.
    private static readonly Guid _courierId = Guid.Parse("11111111-1111-1111-1111-111111111111");
    private static readonly Guid _courierUserId = Guid.Parse("22222222-2222-2222-2222-222222222222");

    private readonly Mock<IShipmentRepository> _shipments = new();
    private readonly Mock<IOutboxRepository> _outbox = new();
    private readonly Mock<IShipmentEventRepository> _events = new();
    private readonly Mock<ICourierRepository> _couriers = new();
    private readonly Mock<ICoreShipmentStatusSyncService> _coreSync = new();
    private readonly Mock<IUnitOfWork> _unitOfWork = new();

    private readonly List<ShipmentEvent> _recordedEvents = new();
    private readonly List<OutboxMessage> _recordedOutbox = new();

    public UpdateShipmentStatusCommandHandlerTests()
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

        // Mặc định chưa có event nào với clientEventId.
        _events
            .Setup(r => r.ExistsByClientEventIdAsync(It.IsAny<Guid>(), It.IsAny<CancellationToken>()))
            .ReturnsAsync(false);

        // Mặc định request đến từ tài xế đang active và sở hữu shipment.
        _couriers
            .Setup(r => r.GetByUserIdAsync(_courierUserId, It.IsAny<CancellationToken>()))
            .ReturnsAsync(CreateCourier());
    }

    private UpdateShipmentStatusCommandHandler CreateHandler() => new(
        _shipments.Object,
        _events.Object,
        _couriers.Object,
        new ShipmentStatusChangeRecorder(_events.Object, _outbox.Object),
        _coreSync.Object,
        _unitOfWork.Object);

    private static Shipment CreateShipment(decimal codExpected = 150_000m) => Shipment.Create(
        orderId: Guid.NewGuid(),
        storeId: Guid.NewGuid(),
        code: "SHP-20261214-0001",
        recipientName: "Nguyễn Văn A",
        recipientPhone: "0901234567",
        addressLine: "123 Lê Lợi",
        wardName: "Bến Nghé",
        provinceName: "TP. Hồ Chí Minh",
        codExpected: codExpected);

    // Courier.Create luôn sinh Id mới và IsActive = true; test cần hồ sơ trùng _courierId
    // (và có thể inactive) nên gán lại qua reflection.
    private static Courier CreateCourier(bool isActive = true)
    {
        var courier = Courier.Create(
            _courierUserId, new[] { Guid.NewGuid() }, "Tài xế A", "0901234567", null);
        typeof(Courier).GetProperty(nameof(Courier.Id))!.SetValue(courier, _courierId);
        if (!isActive)
            typeof(Courier).GetProperty(nameof(Courier.IsActive))!.SetValue(courier, false);
        return courier;
    }

    private static Shipment AssignedShipment(decimal codExpected = 150_000m)
    {
        var shipment = CreateShipment(codExpected);
        shipment.Assign(_courierId);
        return shipment;
    }

    private static Shipment PickedUpShipment(decimal codExpected = 150_000m)
    {
        var shipment = AssignedShipment(codExpected);
        shipment.MarkPickedUp();
        return shipment;
    }

    private static Shipment OutForDeliveryShipment(decimal codExpected = 150_000m)
    {
        var shipment = PickedUpShipment(codExpected);
        shipment.MarkOutForDelivery();
        return shipment;
    }

    private void SetupShipment(Shipment shipment) =>
        _shipments
            .Setup(r => r.GetByIdAsync(shipment.Id, It.IsAny<CancellationToken>()))
            .ReturnsAsync(shipment);

    private static UpdateShipmentStatusCommand Command(
        Guid shipmentId,
        ShipmentStatus status,
        string? note = null,
        string? proofImageUrl = null,
        decimal? codCollected = null,
        bool isAdmin = false,
        Guid? actorUserId = null,
        Guid? clientEventId = null) =>
        new(shipmentId, actorUserId ?? _courierUserId, isAdmin, status, note, proofImageUrl,
            codCollected, null, null, clientEventId);

    private ShipmentStatusChangedIntegrationEvent LastOutboxEvent()
    {
        _recordedOutbox.Should().ContainSingle();
        return JsonSerializer.Deserialize<ShipmentStatusChangedIntegrationEvent>(
            _recordedOutbox[0].Payload, ConsumerOptions)!;
    }

    [Fact]
    public async Task Handle_PickedUp_RecordsEventAndOutbox()
    {
        var shipment = AssignedShipment();
        SetupShipment(shipment);

        var dto = await CreateHandler().Handle(
            Command(shipment.Id, ShipmentStatus.PickedUp), default);

        dto.Status.Should().Be(nameof(ShipmentStatus.PickedUp));
        _recordedEvents.Should().ContainSingle();
        _recordedEvents[0].FromStatus.Should().Be(ShipmentStatus.Assigned);
        _recordedEvents[0].ToStatus.Should().Be(ShipmentStatus.PickedUp);
        _recordedEvents[0].Actor.Should().Be("Tài xế A");   // actor là tên tài xế đang đăng nhập

        var evt = LastOutboxEvent();
        evt.FromStatus.Should().Be("Assigned");
        evt.ToStatus.Should().Be("PickedUp");
        _unitOfWork.Verify(u => u.SaveChangesAsync(It.IsAny<CancellationToken>()), Times.Once());
    }

    [Fact]
    public async Task Handle_OutForDelivery_RecordsEventAndOutbox()
    {
        var shipment = PickedUpShipment();
        SetupShipment(shipment);

        var dto = await CreateHandler().Handle(
            Command(shipment.Id, ShipmentStatus.OutForDelivery), default);

        dto.Status.Should().Be(nameof(ShipmentStatus.OutForDelivery));
        _recordedEvents[0].FromStatus.Should().Be(ShipmentStatus.PickedUp);
        _recordedEvents[0].ToStatus.Should().Be(ShipmentStatus.OutForDelivery);

        var evt = LastOutboxEvent();
        evt.ToStatus.Should().Be("OutForDelivery");
    }

    [Fact]
    public async Task Handle_DeliveredWithCod_SetsCollectedAndRecordsDelivered()
    {
        var shipment = OutForDeliveryShipment(codExpected: 150_000m);
        SetupShipment(shipment);

        var dto = await CreateHandler().Handle(
            Command(shipment.Id, ShipmentStatus.Delivered,
                proofImageUrl: "https://cdn.smartshop/proof.jpg", codCollected: 100_000m), default);

        dto.Status.Should().Be(nameof(ShipmentStatus.Delivered));
        dto.CodCollected.Should().Be(100_000m);
        shipment.CodCollected.Should().Be(100_000m);
        shipment.ProofImageUrl.Should().Be("https://cdn.smartshop/proof.jpg");

        var evt = LastOutboxEvent();
        evt.ToStatus.Should().Be("Delivered");
        evt.CodCollected.Should().Be(100_000m);
        evt.ProofImageUrl.Should().Be("https://cdn.smartshop/proof.jpg");
        _recordedEvents[0].ToStatus.Should().Be(ShipmentStatus.Delivered);
    }

    [Fact]
    public async Task Handle_FailedWithoutNote_ThrowsFailureReasonRequired()
    {
        var shipment = OutForDeliveryShipment();
        SetupShipment(shipment);

        var act = () => CreateHandler().Handle(Command(shipment.Id, ShipmentStatus.Failed), default);

        var ex = await act.Should().ThrowAsync<ConflictException>();
        ex.Which.MessageKey.Should().Be("error.delivery_failure_reason_required");
        _recordedOutbox.Should().BeEmpty();
        _unitOfWork.Verify(u => u.SaveChangesAsync(It.IsAny<CancellationToken>()), Times.Never());
    }

    [Fact]
    public async Task Handle_FailedWithNote_IncrementsAttemptAndPublishesAttemptCount()
    {
        var shipment = OutForDeliveryShipment();
        SetupShipment(shipment);

        var dto = await CreateHandler().Handle(
            Command(shipment.Id, ShipmentStatus.Failed, note: "Khách không nghe máy"), default);

        dto.Status.Should().Be(nameof(ShipmentStatus.Failed));
        shipment.AttemptCount.Should().Be(1);
        _recordedEvents[0].ToStatus.Should().Be(ShipmentStatus.Failed);

        var evt = LastOutboxEvent();
        evt.ToStatus.Should().Be("Failed");
        evt.AttemptCount.Should().Be(1);
        evt.FailureReason.Should().Be("Khách không nghe máy");
    }

    [Fact]
    public async Task Handle_PendingToDelivered_SkipsStepsAndThrowsInvalidTransition()
    {
        var shipment = CreateShipment();
        SetupShipment(shipment);

        var act = () => CreateHandler().Handle(
            Command(shipment.Id, ShipmentStatus.Delivered, codCollected: 0m, isAdmin: true), default);

        var ex = await act.Should().ThrowAsync<ConflictException>();
        ex.Which.MessageKey.Should().Be("error.delivery_shipment_invalid_transition");
        _recordedOutbox.Should().BeEmpty();
        _unitOfWork.Verify(u => u.SaveChangesAsync(It.IsAny<CancellationToken>()), Times.Never());
    }

    [Fact]
    public async Task Handle_StatusAssigned_ThrowsInvalidTransition()
    {
        var shipment = CreateShipment();
        SetupShipment(shipment);

        var act = () => CreateHandler().Handle(
            Command(shipment.Id, ShipmentStatus.Assigned, isAdmin: true), default);

        var ex = await act.Should().ThrowAsync<ConflictException>();
        ex.Which.MessageKey.Should().Be("error.delivery_shipment_invalid_transition");
        ex.Which.Params.Should().Contain("from", "Pending").And.Contain("to", "Assigned");
        _recordedOutbox.Should().BeEmpty();
        _unitOfWork.Verify(u => u.SaveChangesAsync(It.IsAny<CancellationToken>()), Times.Never());
    }

    [Fact]
    public async Task Handle_DuplicateClientEventId_ReturnsCurrentStateWithoutApplying()
    {
        var shipment = AssignedShipment();
        SetupShipment(shipment);
        var clientEventId = Guid.NewGuid();
        _events
            .Setup(r => r.ExistsByClientEventIdAsync(clientEventId, It.IsAny<CancellationToken>()))
            .ReturnsAsync(true);

        var dto = await CreateHandler().Handle(
            Command(shipment.Id, ShipmentStatus.PickedUp, clientEventId: clientEventId), default);

        // Retry từ offline queue: không đổi trạng thái, không ghi event/outbox.
        dto.Status.Should().Be(nameof(ShipmentStatus.Assigned));
        shipment.Status.Should().Be(ShipmentStatus.Assigned);
        _recordedEvents.Should().BeEmpty();
        _recordedOutbox.Should().BeEmpty();
        _unitOfWork.Verify(u => u.SaveChangesAsync(It.IsAny<CancellationToken>()), Times.Never());
    }

    [Fact]
    public async Task Handle_NewClientEventId_RecordsEventWithClientEventId()
    {
        var shipment = AssignedShipment();
        SetupShipment(shipment);
        var clientEventId = Guid.NewGuid();

        await CreateHandler().Handle(
            Command(shipment.Id, ShipmentStatus.PickedUp, clientEventId: clientEventId), default);

        _recordedEvents.Should().ContainSingle();
        _recordedEvents[0].ClientEventId.Should().Be(clientEventId);
    }

    [Fact]
    public async Task Handle_CourierOwnsShipment_UpdatesAndRecordsCourierNameAsActor()
    {
        var shipment = AssignedShipment();
        SetupShipment(shipment);

        var dto = await CreateHandler().Handle(
            Command(shipment.Id, ShipmentStatus.PickedUp), default);

        dto.Status.Should().Be(nameof(ShipmentStatus.PickedUp));
        _recordedEvents.Should().ContainSingle();
        _recordedEvents[0].Actor.Should().Be("Tài xế A");
        _unitOfWork.Verify(u => u.SaveChangesAsync(It.IsAny<CancellationToken>()), Times.Once());
    }

    [Fact]
    public async Task Handle_CourierDoesNotOwnShipment_ThrowsForbiddenWithoutSaving()
    {
        var shipment = CreateShipment();
        shipment.Assign(Guid.NewGuid()); // đơn của tài xế khác
        SetupShipment(shipment);

        var act = () => CreateHandler().Handle(
            Command(shipment.Id, ShipmentStatus.PickedUp), default);

        var ex = await act.Should().ThrowAsync<ForbiddenException>();
        ex.Which.MessageKey.Should().Be("error.delivery_shipment_not_owned");
        _recordedEvents.Should().BeEmpty();
        _recordedOutbox.Should().BeEmpty();
        _unitOfWork.Verify(u => u.SaveChangesAsync(It.IsAny<CancellationToken>()), Times.Never());
    }

    [Fact]
    public async Task Handle_InactiveCourier_ThrowsNotFound()
    {
        var shipment = AssignedShipment();
        SetupShipment(shipment);
        _couriers
            .Setup(r => r.GetByUserIdAsync(_courierUserId, It.IsAny<CancellationToken>()))
            .ReturnsAsync(CreateCourier(isActive: false));

        var act = () => CreateHandler().Handle(
            Command(shipment.Id, ShipmentStatus.PickedUp), default);

        var ex = await act.Should().ThrowAsync<NotFoundException>();
        ex.Which.EntityName.Should().Be("Courier");
        _recordedEvents.Should().BeEmpty();
        _unitOfWork.Verify(u => u.SaveChangesAsync(It.IsAny<CancellationToken>()), Times.Never());
    }

    [Fact]
    public async Task Handle_Admin_UpdatesOtherCouriersShipmentAndRecordsAdminActor()
    {
        var shipment = CreateShipment();
        shipment.Assign(Guid.NewGuid()); // đơn của tài xế khác
        SetupShipment(shipment);

        var dto = await CreateHandler().Handle(
            Command(shipment.Id, ShipmentStatus.PickedUp, isAdmin: true), default);

        dto.Status.Should().Be(nameof(ShipmentStatus.PickedUp));
        _recordedEvents.Should().ContainSingle();
        _recordedEvents[0].Actor.Should().Be("admin");
        // Admin không cần tra hồ sơ tài xế.
        _couriers.Verify(
            r => r.GetByUserIdAsync(It.IsAny<Guid>(), It.IsAny<CancellationToken>()), Times.Never());
        _unitOfWork.Verify(u => u.SaveChangesAsync(It.IsAny<CancellationToken>()), Times.Once());
    }

    [Fact]
    public async Task Handle_ShipmentNotFound_ThrowsNotFound()
    {
        var shipmentId = Guid.NewGuid();
        _shipments
            .Setup(r => r.GetByIdAsync(shipmentId, It.IsAny<CancellationToken>()))
            .ReturnsAsync((Shipment?)null);

        var act = () => CreateHandler().Handle(
            Command(shipmentId, ShipmentStatus.PickedUp), default);

        await act.Should().ThrowAsync<NotFoundException>();
        _unitOfWork.Verify(u => u.SaveChangesAsync(It.IsAny<CancellationToken>()), Times.Never());
    }
}
