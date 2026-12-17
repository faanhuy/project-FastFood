using FluentAssertions;
using Moq;
using SmartShop.Delivery.Application.Features.Shipments.Queries.GetMyShipments;
using SmartShop.Delivery.Domain.Common.Exceptions;
using SmartShop.Delivery.Domain.Entities;
using SmartShop.Delivery.Domain.Enums;
using SmartShop.Delivery.Domain.Interfaces;
using Xunit;

namespace SmartShop.Delivery.Tests.Features;

public class GetMyShipmentsQueryHandlerTests
{
    private readonly Mock<IShipmentRepository> _shipments = new();
    private readonly Mock<ICourierRepository> _couriers = new();

    private GetMyShipmentsQueryHandler CreateHandler() => new(_shipments.Object, _couriers.Object);

    private static Courier CreateCourier(Guid? userId = null, string name = "Tài xế A") =>
        Courier.Create(
            userId ?? Guid.NewGuid(),
            new[] { Guid.NewGuid() },
            name,
            "0901234567",
            "Wave");

    private static Shipment CreateShipment(Guid courierId) => Shipment.Create(
        orderId: Guid.NewGuid(),
        storeId: Guid.NewGuid(),
        code: $"SHP-{Guid.NewGuid():N}",
        recipientName: "Nguyễn Văn A",
        recipientPhone: "0901234567",
        addressLine: "123 Lê Lợi",
        wardName: "Bến Nghé",
        provinceName: "TP. Hồ Chí Minh",
        codExpected: 150_000m);

    private void SetupCourier(Courier? courier)
        => _couriers
            .Setup(r => r.GetByUserIdAsync(It.IsAny<Guid>(), It.IsAny<CancellationToken>()))
            .ReturnsAsync(courier);

    private void SetupSearch(
        List<Shipment> items,
        int totalCount,
        Action<Guid, ShipmentStatus?, bool, int, int>? capture = null)
    {
        _shipments
            .Setup(r => r.SearchByCourierAsync(
                It.IsAny<Guid>(), It.IsAny<ShipmentStatus?>(), It.IsAny<bool>(),
                It.IsAny<int>(), It.IsAny<int>(), It.IsAny<CancellationToken>()))
            .Callback<Guid, ShipmentStatus?, bool, int, int, CancellationToken>(
                (courierId, status, active, skip, take, _) => capture?.Invoke(courierId, status, active, skip, take))
            .ReturnsAsync((items, totalCount));
    }

    [Fact]
    public async Task Handle_ResolvesCourierByUserId_AndPassesPaging()
    {
        var userId = Guid.NewGuid();
        var courier = CreateCourier(userId);
        SetupCourier(courier);
        Guid capturedCourierId = Guid.Empty;
        int capturedSkip = 0, capturedTake = 0;
        SetupSearch(new List<Shipment>(), 0, (id, _, _, skip, take) =>
        {
            capturedCourierId = id;
            capturedSkip = skip;
            capturedTake = take;
        });

        await CreateHandler().Handle(new GetMyShipmentsQuery(userId, null, Page: 2, PageSize: 10), default);

        capturedCourierId.Should().Be(courier.Id);
        capturedSkip.Should().Be(10);
        capturedTake.Should().Be(10);
    }

    [Fact]
    public async Task Handle_CourierNotFound_ThrowsNotFoundException()
    {
        SetupCourier(null);

        var act = () => CreateHandler().Handle(
            new GetMyShipmentsQuery(Guid.NewGuid(), null), default);

        await act.Should().ThrowAsync<NotFoundException>();
    }

    [Fact]
    public async Task Handle_PassesParsedStatus()
    {
        SetupCourier(CreateCourier());
        ShipmentStatus? capturedStatus = null;
        SetupSearch(new List<Shipment>(), 0, (_, status, _, _, _) => capturedStatus = status);

        await CreateHandler().Handle(
            new GetMyShipmentsQuery(Guid.NewGuid(), "outfordelivery"), default);

        capturedStatus.Should().Be(ShipmentStatus.OutForDelivery);
    }

    [Fact]
    public async Task Handle_InvalidStatus_ThrowsConflict()
    {
        SetupCourier(CreateCourier());

        var act = () => CreateHandler().Handle(
            new GetMyShipmentsQuery(Guid.NewGuid(), "99"), default);

        await act.Should().ThrowAsync<ConflictException>();
    }

    [Fact]
    public async Task Handle_ClampsPageSizeTo100_AndPageBelowOne()
    {
        SetupCourier(CreateCourier());
        int capturedSkip = 0, capturedTake = 0;
        SetupSearch(new List<Shipment>(), 0, (_, _, _, skip, take) =>
        {
            capturedSkip = skip;
            capturedTake = take;
        });

        await CreateHandler().Handle(
            new GetMyShipmentsQuery(Guid.NewGuid(), null, Page: 0, PageSize: 500), default);

        capturedSkip.Should().Be(0);
        capturedTake.Should().Be(100);
    }

    [Fact]
    public async Task Handle_ActiveFilter_PassesTrueToRepository()
    {
        SetupCourier(CreateCourier());
        var capturedActive = false;
        SetupSearch(new List<Shipment>(), 0, (_, _, active, _, _) => capturedActive = active);

        await CreateHandler().Handle(
            new GetMyShipmentsQuery(Guid.NewGuid(), null, Active: true), default);

        capturedActive.Should().BeTrue();
    }

    [Fact]
    public async Task Handle_ActiveNotSet_PassesFalseToRepository()
    {
        SetupCourier(CreateCourier());
        var capturedActive = true;
        SetupSearch(new List<Shipment>(), 0, (_, _, active, _, _) => capturedActive = active);

        await CreateHandler().Handle(new GetMyShipmentsQuery(Guid.NewGuid(), null), default);

        capturedActive.Should().BeFalse();
    }

    [Fact]
    public async Task Handle_MapsCourierNameAndFields()
    {
        var courier = CreateCourier(name: "Nguyễn Tài Xế");
        SetupCourier(courier);
        var shipment = CreateShipment(courier.Id);
        SetupSearch(new List<Shipment> { shipment }, 1);

        var result = await CreateHandler().Handle(
            new GetMyShipmentsQuery(Guid.NewGuid(), null), default);

        result.TotalCount.Should().Be(1);
        result.Items.Should().ContainSingle();
        var item = result.Items[0];
        item.Id.Should().Be(shipment.Id);
        item.CourierName.Should().Be("Nguyễn Tài Xế");
        item.RecipientPhone.Should().Be("0901234567");
    }
}
