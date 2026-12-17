using FluentAssertions;
using Moq;
using SmartShop.Delivery.Application.Features.Shipments.Queries.GetAvailableShipments;
using SmartShop.Delivery.Domain.Common.Exceptions;
using SmartShop.Delivery.Domain.Entities;
using SmartShop.Delivery.Domain.Interfaces;
using Xunit;

namespace SmartShop.Delivery.Tests.Features;

public class GetAvailableShipmentsQueryHandlerTests
{
    private readonly Mock<IShipmentRepository> _shipments = new();
    private readonly Mock<ICourierRepository> _couriers = new();

    private GetAvailableShipmentsQueryHandler CreateHandler() =>
        new(_shipments.Object, _couriers.Object);

    private static Courier CreateCourier(Guid storeId) =>
        Courier.Create(Guid.NewGuid(), new[] { storeId }, "Trần Văn B", "0901111111", null);

    private static Shipment CreateShipment(Guid storeId, DateTime createdAt)
    {
        var shipment = Shipment.Create(
            orderId: Guid.NewGuid(),
            storeId: storeId,
            code: "SHP-20261218-0001",
            recipientName: "Nguyễn Văn A",
            recipientPhone: "0901234567",
            addressLine: "123 Lê Lợi",
            wardName: "Bến Nghé",
            provinceName: "TP. Hồ Chí Minh",
            codExpected: 150_000m);
        shipment.CreatedAt = createdAt;
        return shipment;
    }

    [Fact]
    public async Task Handle_MapsRemainingMinutesAndPassesCourierStores()
    {
        var storeId = Guid.NewGuid();
        var courier = CreateCourier(storeId);
        var createdAt = DateTime.UtcNow.AddMinutes(-10);
        var shipment = CreateShipment(storeId, createdAt);

        _couriers.Setup(r => r.GetByUserIdAsync(courier.UserId, It.IsAny<CancellationToken>()))
            .ReturnsAsync(courier);
        _shipments
            .Setup(r => r.SearchAvailableForCourierAsync(
                It.Is<IReadOnlyCollection<Guid>>(ids => ids.Contains(storeId)),
                It.IsAny<DateTime>(),
                0,
                20,
                It.IsAny<CancellationToken>()))
            .ReturnsAsync((new List<Shipment> { shipment }, 1));

        var result = await CreateHandler().Handle(
            new GetAvailableShipmentsQuery(courier.UserId, 30, 1, 20), default);

        result.TotalCount.Should().Be(1);
        result.Items.Should().ContainSingle();
        result.Items[0].Id.Should().Be(shipment.Id);
        result.Items[0].RemainingMinutes.Should().BeInRange(19, 20);
    }

    [Fact]
    public async Task Handle_CourierNotFound_ThrowsNotFound()
    {
        var userId = Guid.NewGuid();
        _couriers.Setup(r => r.GetByUserIdAsync(userId, It.IsAny<CancellationToken>()))
            .ReturnsAsync((Courier?)null);

        var act = () => CreateHandler().Handle(
            new GetAvailableShipmentsQuery(userId, 30), default);

        await act.Should().ThrowAsync<NotFoundException>();
    }
}
