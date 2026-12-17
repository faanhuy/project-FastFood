using FluentAssertions;
using Moq;
using SmartShop.Delivery.Application.Features.Shipments.Queries.GetShipmentByOrder;
using SmartShop.Delivery.Domain.Common.Exceptions;
using SmartShop.Delivery.Domain.Entities;
using SmartShop.Delivery.Domain.Interfaces;
using Xunit;

namespace SmartShop.Delivery.Tests.Features;

public class GetShipmentByOrderQueryHandlerTests
{
    private readonly Mock<IShipmentRepository> _shipments = new();

    private static Shipment CreateShipment() => Shipment.Create(
        orderId: Guid.NewGuid(),
        storeId: Guid.NewGuid(),
        code: "SHP-20261214-A1B2C3",
        recipientName: "Nguyễn Văn A",
        recipientPhone: "0901234567",
        addressLine: "123 Lê Lợi",
        wardName: "Bến Nghé",
        provinceName: "TP. Hồ Chí Minh",
        codExpected: 150_000m);

    [Fact]
    public async Task Handle_ShipmentExists_ReturnsMappedDto()
    {
        var shipment = CreateShipment();
        _shipments
            .Setup(r => r.GetByOrderIdAsync(shipment.OrderId, It.IsAny<CancellationToken>()))
            .ReturnsAsync(shipment);

        var dto = await new GetShipmentByOrderQueryHandler(_shipments.Object)
            .Handle(new GetShipmentByOrderQuery(shipment.OrderId), default);

        dto.Id.Should().Be(shipment.Id);
        dto.OrderId.Should().Be(shipment.OrderId);
        dto.Code.Should().Be(shipment.Code);
        dto.Status.Should().Be("Pending");
        dto.CourierId.Should().BeNull();
        dto.RecipientName.Should().Be(shipment.RecipientName);
        dto.RecipientPhone.Should().Be(shipment.RecipientPhone);
        dto.AddressLine.Should().Be(shipment.AddressLine);
        dto.WardName.Should().Be(shipment.WardName);
        dto.ProvinceName.Should().Be(shipment.ProvinceName);
        dto.CodExpected.Should().Be(150_000m);
        dto.CodCollected.Should().Be(0);
        dto.AttemptCount.Should().Be(0);
        dto.DeliveredAt.Should().BeNull();
        dto.CreatedAt.Should().Be(shipment.CreatedAt);
    }

    [Fact]
    public async Task Handle_ShipmentNotFound_ThrowsNotFoundException()
    {
        var orderId = Guid.NewGuid();
        _shipments
            .Setup(r => r.GetByOrderIdAsync(orderId, It.IsAny<CancellationToken>()))
            .ReturnsAsync((Shipment?)null);

        var act = () => new GetShipmentByOrderQueryHandler(_shipments.Object)
            .Handle(new GetShipmentByOrderQuery(orderId), default);

        await act.Should().ThrowAsync<NotFoundException>();
    }
}
