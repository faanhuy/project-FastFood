using FluentAssertions;
using Moq;
using SmartShop.Delivery.Application.Features.Shipments.Queries.GetShipments;
using SmartShop.Delivery.Domain.Common.Exceptions;
using SmartShop.Delivery.Domain.Entities;
using SmartShop.Delivery.Domain.Enums;
using SmartShop.Delivery.Domain.Interfaces;
using SmartShop.Delivery.Domain.Models;
using Xunit;

namespace SmartShop.Delivery.Tests.Features;

public class GetShipmentsQueryHandlerTests
{
    private readonly Mock<IShipmentRepository> _shipments = new();
    private readonly Mock<ICourierRepository> _couriers = new();

    private GetShipmentsQueryHandler CreateHandler() => new(_shipments.Object, _couriers.Object);

    private static Shipment CreateShipment(Guid? storeId = null) => Shipment.Create(
        orderId: Guid.NewGuid(),
        storeId: storeId ?? Guid.NewGuid(),
        code: $"SHP-{Guid.NewGuid():N}",
        recipientName: "Nguyễn Văn A",
        recipientPhone: "0901234567",
        addressLine: "123 Lê Lợi",
        wardName: "Bến Nghé",
        provinceName: "TP. Hồ Chí Minh",
        codExpected: 150_000m);

    private void SetupSearch(
        List<Shipment> items,
        int totalCount,
        Action<ShipmentSearchFilter>? capture = null)
    {
        _shipments
            .Setup(r => r.SearchAsync(It.IsAny<ShipmentSearchFilter>(), It.IsAny<CancellationToken>()))
            .Callback<ShipmentSearchFilter, CancellationToken>((filter, _) => capture?.Invoke(filter))
            .ReturnsAsync((items, totalCount));
    }

    [Fact]
    public async Task Handle_PassesFiltersToRepository()
    {
        var storeId = Guid.NewGuid();
        var date = new DateOnly(2026, 12, 14);
        ShipmentSearchFilter? captured = null;

        SetupSearch(new List<Shipment>(), 0, filter => captured = filter);

        await CreateHandler().Handle(new GetShipmentsQuery("OutForDelivery", storeId, date), default);

        captured.Should().NotBeNull();
        captured!.Status.Should().Be(ShipmentStatus.OutForDelivery);
        captured.StoreId.Should().Be(storeId);
        captured.Date.Should().Be(date);
    }

    [Fact]
    public async Task Handle_UnassignedFilter_PassesTrueToRepository()
    {
        ShipmentSearchFilter? captured = null;
        SetupSearch(new List<Shipment>(), 0, filter => captured = filter);

        await CreateHandler().Handle(new GetShipmentsQuery(null, null, null, Unassigned: true), default);

        captured!.UnassignedOnly.Should().BeTrue();
    }

    [Fact]
    public async Task Handle_UnassignedNotSet_PassesFalseToRepository()
    {
        ShipmentSearchFilter? captured = null;
        SetupSearch(new List<Shipment>(), 0, filter => captured = filter);

        await CreateHandler().Handle(new GetShipmentsQuery(null, null, null), default);

        captured!.UnassignedOnly.Should().BeFalse();
    }

    [Fact]
    public async Task Handle_ComputesSkipAndTakeFromPage()
    {
        ShipmentSearchFilter? captured = null;

        SetupSearch(new List<Shipment>(), 0, filter => captured = filter);

        await CreateHandler().Handle(
            new GetShipmentsQuery(null, null, null, Page: 3, PageSize: 20), default);

        captured!.Skip.Should().Be(40);
        captured.Take.Should().Be(20);
    }

    [Fact]
    public async Task Handle_PageSizeAboveMax_IsClampedTo100()
    {
        ShipmentSearchFilter? captured = null;
        SetupSearch(new List<Shipment>(), 0, filter => captured = filter);

        await CreateHandler().Handle(
            new GetShipmentsQuery(null, null, null, PageSize: 500), default);

        captured!.Take.Should().Be(100);
    }

    [Fact]
    public async Task Handle_PageBelowOne_DefaultsToFirstPage()
    {
        ShipmentSearchFilter? captured = null;
        SetupSearch(new List<Shipment>(), 0, filter => captured = filter);

        await CreateHandler().Handle(
            new GetShipmentsQuery(null, null, null, Page: 0, PageSize: 10), default);

        captured!.Skip.Should().Be(0);
    }

    [Fact]
    public async Task Handle_MapsCourierNameFromCourierRepository()
    {
        var shipment = CreateShipment();
        var courier = Courier.Create(
            Guid.NewGuid(), new[] { shipment.StoreId }, "Trần Văn B", "0901111111", "Wave Alpha");
        shipment.Assign(courier.Id);

        SetupSearch(new List<Shipment> { shipment }, 1);
        _couriers
            .Setup(r => r.GetByIdsAsync(It.IsAny<IReadOnlyCollection<Guid>>(), It.IsAny<CancellationToken>()))
            .ReturnsAsync(new List<Courier> { courier });

        var result = await CreateHandler().Handle(new GetShipmentsQuery(null, null, null), default);

        result.Items.Should().ContainSingle();
        result.Items[0].CourierId.Should().Be(courier.Id);
        result.Items[0].CourierName.Should().Be("Trần Văn B");
        result.TotalCount.Should().Be(1);
        result.TotalPages.Should().Be(1);
    }

    [Fact]
    public async Task Handle_NoCourierAssigned_DoesNotQueryCouriersAndLeavesNameNull()
    {
        SetupSearch(new List<Shipment> { CreateShipment() }, 1);

        var result = await CreateHandler().Handle(new GetShipmentsQuery(null, null, null), default);

        result.Items[0].CourierName.Should().BeNull();
        _couriers.Verify(
            r => r.GetByIdsAsync(It.IsAny<IReadOnlyCollection<Guid>>(), It.IsAny<CancellationToken>()),
            Times.Never());
    }

    [Fact]
    public async Task Handle_UnknownStatus_ThrowsConflictAndSkipsRepository()
    {
        var act = () => CreateHandler().Handle(new GetShipmentsQuery("NotAStatus", null, null), default);

        var ex = await act.Should().ThrowAsync<ConflictException>();
        ex.Which.MessageKey.Should().Be("error.delivery_shipment_invalid_status");
        ex.Which.Params.Should().ContainKey("status").WhoseValue.Should().Be("NotAStatus");

        _shipments.Verify(
            r => r.SearchAsync(It.IsAny<ShipmentSearchFilter>(), It.IsAny<CancellationToken>()),
            Times.Never());
    }

    [Fact]
    public async Task Handle_EmptyStatus_TreatedAsNoFilter()
    {
        ShipmentSearchFilter? captured = null;
        SetupSearch(new List<Shipment>(), 0, filter => captured = filter);

        await CreateHandler().Handle(new GetShipmentsQuery("  ", null, null), default);

        captured.Should().NotBeNull();
        captured!.Status.Should().BeNull();
    }
}
