using System.Text.Json;
using FluentAssertions;
using Moq;
using SmartShop.Contracts.Events;
using SmartShop.Delivery.Application.Common.Interfaces;
using SmartShop.Delivery.Application.IntegrationEvents;
using SmartShop.Delivery.Domain.Entities;
using SmartShop.Delivery.Domain.Enums;
using SmartShop.Delivery.Domain.Interfaces;
using Xunit;

namespace SmartShop.Delivery.Tests.IntegrationEvents;

public class OrderReadyForDeliveryEventHandlerTests
{
    private readonly Mock<IShipmentRepository> _shipments = new();
    private readonly Mock<IInboxMessageRepository> _inbox = new();
    private readonly Mock<IUnitOfWork> _unitOfWork = new();

    public OrderReadyForDeliveryEventHandlerTests()
    {
        // Mặc định: event mới, đơn chưa có shipment.
        _shipments.Setup(r => r.GetByOrderIdAsync(It.IsAny<Guid>(), It.IsAny<CancellationToken>()))
            .ReturnsAsync((Shipment?)null);
        _inbox.Setup(r => r.ExistsAsync(It.IsAny<Guid>(), It.IsAny<CancellationToken>()))
            .ReturnsAsync(false);
    }

    private OrderReadyForDeliveryEventHandler CreateHandler() =>
        new(_shipments.Object, _inbox.Object, _unitOfWork.Object);

    private static OrderReadyForDeliveryIntegrationEvent ValidEvent(
        Guid? eventId = null,
        Guid? orderId = null,
        Guid? storeId = null,
        string recipientName = "Nguyễn Văn A",
        decimal codAmount = 150_000m,
        int itemCount = 2) => new(
            EventId: eventId ?? Guid.NewGuid(),
            OrderId: orderId ?? Guid.NewGuid(),
            UserId: Guid.NewGuid(),
            StoreId: storeId ?? Guid.NewGuid(),
            OrderCode: "ORD-20261214-0001",
            CodAmount: codAmount,
            RecipientName: recipientName,
            RecipientPhone: "0901234567",
            AddressLine: "123 Lê Lợi",
            WardName: "Bến Nghé",
            ProvinceName: "TP. Hồ Chí Minh",
            ItemCount: itemCount,
            TotalAmount: 150_000m,
            OccurredAt: DateTime.UtcNow);

    // Core ghi payload vào Outbox bằng JsonSerializer.Serialize mặc định (PascalCase) —
    // test dựng payload đúng cách đó để bắt được lệch định dạng giữa 2 service.
    private static string Payload(OrderReadyForDeliveryIntegrationEvent evt) =>
        JsonSerializer.Serialize(evt);

    [Fact]
    public async Task HandleAsync_NewEvent_CreatesPendingShipmentAndInboxInOneSave()
    {
        var evt = ValidEvent();
        Shipment? added = null;
        _shipments
            .Setup(r => r.AddAsync(It.IsAny<Shipment>(), It.IsAny<CancellationToken>()))
            .Callback<Shipment, CancellationToken>((shipment, _) => added = shipment)
            .Returns(Task.CompletedTask);

        await CreateHandler().HandleAsync(EventTopics.OrderReadyForDelivery, Payload(evt), default);

        added.Should().NotBeNull();
        added!.OrderId.Should().Be(evt.OrderId);
        added.StoreId.Should().Be(evt.StoreId);
        added.Status.Should().Be(ShipmentStatus.Pending);
        added.CodExpected.Should().Be(evt.CodAmount);
        added.CodCollected.Should().Be(0);
        added.RecipientName.Should().Be(evt.RecipientName);
        added.RecipientPhone.Should().Be(evt.RecipientPhone);

        // Code: SHP-yyyyMMdd-{6 ký tự đầu OrderId, uppercase}
        added.Code.Should().MatchRegex("^SHP-\\d{8}-[0-9A-F]{6}$");
        added.Code.Should().EndWith(evt.OrderId.ToString("N")[..6].ToUpperInvariant());

        _inbox.Verify(r => r.AddAsync(
            It.Is<InboxMessage>(m => m.Id == evt.EventId), It.IsAny<CancellationToken>()), Times.Once());
        _unitOfWork.Verify(u => u.SaveChangesAsync(It.IsAny<CancellationToken>()), Times.Once());
    }

    [Fact]
    public async Task HandleAsync_DuplicateEventId_DoesNothing()
    {
        var evt = ValidEvent();
        _inbox.Setup(r => r.ExistsAsync(evt.EventId, It.IsAny<CancellationToken>())).ReturnsAsync(true);

        await CreateHandler().HandleAsync(EventTopics.OrderReadyForDelivery, Payload(evt), default);

        _shipments.Verify(r => r.AddAsync(It.IsAny<Shipment>(), It.IsAny<CancellationToken>()), Times.Never());
        _inbox.Verify(r => r.AddAsync(It.IsAny<InboxMessage>(), It.IsAny<CancellationToken>()), Times.Never());
        _unitOfWork.Verify(u => u.SaveChangesAsync(It.IsAny<CancellationToken>()), Times.Never());
    }

    [Fact]
    public async Task HandleAsync_ShipmentAlreadyExistsForOrder_StillRecordsInbox()
    {
        var evt = ValidEvent();
        var existing = Shipment.Create(
            evt.OrderId, evt.StoreId, "SHP-20261214-EXIST1",
            "Nguyễn Văn A", "0901234567", "123 Lê Lợi", null, null, 0);
        _shipments.Setup(r => r.GetByOrderIdAsync(evt.OrderId, It.IsAny<CancellationToken>()))
            .ReturnsAsync(existing);

        await CreateHandler().HandleAsync(EventTopics.OrderReadyForDelivery, Payload(evt), default);

        _shipments.Verify(r => r.AddAsync(It.IsAny<Shipment>(), It.IsAny<CancellationToken>()), Times.Never());
        _inbox.Verify(r => r.AddAsync(
            It.Is<InboxMessage>(m => m.Id == evt.EventId), It.IsAny<CancellationToken>()), Times.Once());
        _unitOfWork.Verify(u => u.SaveChangesAsync(It.IsAny<CancellationToken>()), Times.Once());
    }

    [Theory]
    [InlineData("")]
    [InlineData("not json")]
    [InlineData("{")]
    [InlineData("null")]
    public async Task HandleAsync_UnreadablePayload_ThrowsInvalidEvent(string payload)
    {
        var act = () => CreateHandler().HandleAsync(EventTopics.OrderReadyForDelivery, payload, default);

        await act.Should().ThrowAsync<InvalidIntegrationEventException>();
        _unitOfWork.Verify(u => u.SaveChangesAsync(It.IsAny<CancellationToken>()), Times.Never());
    }

    [Fact]
    public async Task HandleAsync_EmptyOrderId_ThrowsInvalidEvent()
    {
        var evt = ValidEvent(orderId: Guid.Empty);

        var act = () => CreateHandler().HandleAsync(EventTopics.OrderReadyForDelivery, Payload(evt), default);

        await act.Should().ThrowAsync<InvalidIntegrationEventException>();
        _shipments.Verify(r => r.AddAsync(It.IsAny<Shipment>(), It.IsAny<CancellationToken>()), Times.Never());
        _unitOfWork.Verify(u => u.SaveChangesAsync(It.IsAny<CancellationToken>()), Times.Never());
    }

    [Fact]
    public async Task HandleAsync_MissingRecipientName_ThrowsInvalidEvent()
    {
        var evt = ValidEvent(recipientName: " ");

        var act = () => CreateHandler().HandleAsync(EventTopics.OrderReadyForDelivery, Payload(evt), default);

        await act.Should().ThrowAsync<InvalidIntegrationEventException>();
        _shipments.Verify(r => r.AddAsync(It.IsAny<Shipment>(), It.IsAny<CancellationToken>()), Times.Never());
        _unitOfWork.Verify(u => u.SaveChangesAsync(It.IsAny<CancellationToken>()), Times.Never());
    }

    [Fact]
    public async Task HandleAsync_TopicItDoesNotHandle_ThrowsInvalidEvent()
    {
        var act = () => CreateHandler().HandleAsync(EventTopics.OrderCancelled, Payload(ValidEvent()), default);

        await act.Should().ThrowAsync<InvalidIntegrationEventException>();
        _shipments.Verify(r => r.AddAsync(It.IsAny<Shipment>(), It.IsAny<CancellationToken>()), Times.Never());
        _unitOfWork.Verify(u => u.SaveChangesAsync(It.IsAny<CancellationToken>()), Times.Never());
    }

    [Fact]
    public void Topics_AreExactlyTheReadyForDeliveryEvent()
    {
        OrderReadyForDeliveryEventHandler.Topics.Should()
            .BeEquivalentTo(new[] { "smartshop.order.ready-for-delivery" });
    }
}
