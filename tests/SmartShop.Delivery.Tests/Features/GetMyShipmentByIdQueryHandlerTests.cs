using FluentAssertions;
using Moq;
using SmartShop.Delivery.Application.Features.Shipments.Queries.GetMyShipmentById;
using SmartShop.Delivery.Domain.Common.Exceptions;
using SmartShop.Delivery.Domain.Entities;
using SmartShop.Delivery.Domain.Interfaces;
using Xunit;

namespace SmartShop.Delivery.Tests.Features;

public class GetMyShipmentByIdQueryHandlerTests
{
    private readonly Mock<IShipmentRepository> _shipments = new();
    private readonly Mock<ICourierRepository> _couriers = new();

    private GetMyShipmentByIdQueryHandler CreateHandler() => new(_shipments.Object, _couriers.Object);

    private static Courier CreateCourier(Guid? userId = null) => Courier.Create(
        userId ?? Guid.NewGuid(), new[] { Guid.NewGuid() }, "Tài xế A", "0901234567", "Wave");

    private static Shipment CreateShipment() => Shipment.Create(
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

    private void SetupShipment(Shipment? shipment)
        => _shipments
            .Setup(r => r.GetByIdAsync(It.IsAny<Guid>(), It.IsAny<CancellationToken>()))
            .ReturnsAsync(shipment);

    [Fact]
    public async Task Handle_OwnShipment_ReturnsDto()
    {
        var courier = CreateCourier();
        SetupCourier(courier);
        var shipment = CreateShipment();
        shipment.Assign(courier.Id);
        SetupShipment(shipment);

        var result = await CreateHandler().Handle(
            new GetMyShipmentByIdQuery(Guid.NewGuid(), shipment.Id), default);

        result.Id.Should().Be(shipment.Id);
        result.RecipientPhone.Should().Be("0901234567");
        result.CodExpected.Should().Be(150_000m);
    }

    [Fact]
    public async Task Handle_CourierNotFound_ThrowsNotFoundException()
    {
        SetupCourier(null);

        var act = () => CreateHandler().Handle(
            new GetMyShipmentByIdQuery(Guid.NewGuid(), Guid.NewGuid()), default);

        await act.Should().ThrowAsync<NotFoundException>();
    }

    [Fact]
    public async Task Handle_ShipmentOfAnotherCourier_ThrowsNotFoundException()
    {
        SetupCourier(CreateCourier());
        var shipment = CreateShipment();
        shipment.Assign(Guid.NewGuid()); // courier khác
        SetupShipment(shipment);

        var act = () => CreateHandler().Handle(
            new GetMyShipmentByIdQuery(Guid.NewGuid(), shipment.Id), default);

        await act.Should().ThrowAsync<NotFoundException>();
    }

    [Fact]
    public async Task Handle_ShipmentMissing_ThrowsNotFoundException()
    {
        SetupCourier(CreateCourier());
        SetupShipment(null);

        var act = () => CreateHandler().Handle(
            new GetMyShipmentByIdQuery(Guid.NewGuid(), Guid.NewGuid()), default);

        await act.Should().ThrowAsync<NotFoundException>();
    }
}
