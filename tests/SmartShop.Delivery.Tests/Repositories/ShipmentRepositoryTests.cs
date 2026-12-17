using FluentAssertions;
using Microsoft.EntityFrameworkCore;
using SmartShop.Delivery.Domain.Entities;
using SmartShop.Delivery.Domain.Enums;
using SmartShop.Delivery.Domain.Models;
using SmartShop.Delivery.Infrastructure.Persistence;
using SmartShop.Delivery.Infrastructure.Repositories;
using Xunit;

namespace SmartShop.Delivery.Tests.Repositories;

/// <summary>
/// Test câu query thật của ShipmentRepository trên EF InMemory (thay vì chỉ mock
/// interface) để filter Unassigned/status/store/date không bị sai điều kiện AND.
/// </summary>
public class ShipmentRepositoryTests
{
    private static DeliveryDbContext CreateContext() =>
        new(new DbContextOptionsBuilder<DeliveryDbContext>()
            .UseInMemoryDatabase($"delivery-{Guid.NewGuid():N}")
            .Options);

    private static Shipment CreateShipment(Guid storeId) => Shipment.Create(
        orderId: Guid.NewGuid(),
        storeId: storeId,
        code: $"SHP-{Guid.NewGuid():N}",
        recipientName: "Nguyễn Văn A",
        recipientPhone: "0901234567",
        addressLine: "123 Lê Lợi",
        wardName: "Bến Nghé",
        provinceName: "TP. Hồ Chí Minh",
        codExpected: 150_000m);

    [Fact]
    public async Task SearchAsync_UnassignedOnly_ReturnsOnlyShipmentsWithoutCourier()
    {
        using var context = CreateContext();
        var storeId = Guid.NewGuid();
        var unassigned = CreateShipment(storeId);
        var assigned = CreateShipment(storeId);
        assigned.Assign(Guid.NewGuid());
        context.Shipments.AddRange(unassigned, assigned);
        await context.SaveChangesAsync();

        var repository = new ShipmentRepository(context);

        var (items, totalCount) = await repository.SearchAsync(
            new ShipmentSearchFilter(null, null, null, UnassignedOnly: true, 0, 20));

        totalCount.Should().Be(1);
        items.Should().ContainSingle().Which.Id.Should().Be(unassigned.Id);
    }

    [Fact]
    public async Task SearchAsync_UnassignedOnly_ExcludesCancelledShipments()
    {
        using var context = CreateContext();
        var storeId = Guid.NewGuid();
        var waiting = CreateShipment(storeId);
        var cancelled = CreateShipment(storeId);
        cancelled.Cancel();
        context.Shipments.AddRange(waiting, cancelled);
        await context.SaveChangesAsync();

        var repository = new ShipmentRepository(context);

        var (items, totalCount) = await repository.SearchAsync(
            new ShipmentSearchFilter(null, null, null, UnassignedOnly: true, 0, 20));

        totalCount.Should().Be(1);
        items.Should().ContainSingle().Which.Id.Should().Be(waiting.Id);
    }

    [Fact]
    public async Task SearchAsync_CombinesStatusStoreDateAndUnassignedFilters()
    {
        using var context = CreateContext();
        var storeA = Guid.NewGuid();
        var storeB = Guid.NewGuid();

        var match = CreateShipment(storeA);            // Pending, chưa gán, store A, hôm nay
        var otherStore = CreateShipment(storeB);       // khác store
        var assigned = CreateShipment(storeA);         // đã gán → status Assigned

        assigned.Assign(Guid.NewGuid());
        context.Shipments.AddRange(match, otherStore, assigned);
        await context.SaveChangesAsync();

        var repository = new ShipmentRepository(context);

        var (items, totalCount) = await repository.SearchAsync(new ShipmentSearchFilter(
            Status: ShipmentStatus.Pending,
            StoreId: storeA,
            Date: DateOnly.FromDateTime(DateTime.UtcNow),
            UnassignedOnly: true,
            Skip: 0,
            Take: 20));

        totalCount.Should().Be(1);
        items.Should().ContainSingle().Which.Id.Should().Be(match.Id);
    }

    [Fact]
    public async Task SearchByCourierAsync_ActiveOnly_ReturnsOnlyOrdersStillNeedingWork()
    {
        using var context = CreateContext();
        var courierId = Guid.NewGuid();

        var assigned = CreateShipment(Guid.NewGuid());
        assigned.Assign(courierId);

        var pickedUp = CreateShipment(Guid.NewGuid());
        pickedUp.Assign(courierId);
        pickedUp.MarkPickedUp();

        var outForDelivery = CreateShipment(Guid.NewGuid());
        outForDelivery.Assign(courierId);
        outForDelivery.MarkPickedUp();
        outForDelivery.MarkOutForDelivery();

        var delivered = CreateShipment(Guid.NewGuid());
        delivered.Assign(courierId);
        delivered.MarkPickedUp();
        delivered.MarkOutForDelivery();
        delivered.MarkDelivered(codCollected: 0, proofImageUrl: null);

        var otherCourier = CreateShipment(Guid.NewGuid());
        otherCourier.Assign(Guid.NewGuid());

        context.Shipments.AddRange(assigned, pickedUp, outForDelivery, delivered, otherCourier);
        await context.SaveChangesAsync();

        var repository = new ShipmentRepository(context);

        var (activeItems, activeTotal) = await repository.SearchByCourierAsync(
            courierId, status: null, activeOnly: true, skip: 0, take: 20);
        var (deliveredItems, deliveredTotal) = await repository.SearchByCourierAsync(
            courierId, status: ShipmentStatus.Delivered, activeOnly: false, skip: 0, take: 20);

        activeTotal.Should().Be(3);
        activeItems.Select(i => i.Id).Should().BeEquivalentTo(
            new[] { assigned.Id, pickedUp.Id, outForDelivery.Id });

        deliveredTotal.Should().Be(1);
        deliveredItems.Should().ContainSingle().Which.Id.Should().Be(delivered.Id);
    }
}
