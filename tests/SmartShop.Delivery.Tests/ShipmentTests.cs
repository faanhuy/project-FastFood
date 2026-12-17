using FluentAssertions;
using SmartShop.Delivery.Domain.Common.Exceptions;
using SmartShop.Delivery.Domain.Entities;
using SmartShop.Delivery.Domain.Enums;
using Xunit;

namespace SmartShop.Delivery.Tests;

public class ShipmentTests
{
    private static readonly Guid CourierId = Guid.NewGuid();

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

    private static Shipment OutForDeliveryShipment(decimal codExpected = 150_000m)
    {
        var shipment = CreateShipment(codExpected);
        shipment.Assign(CourierId);
        shipment.MarkPickedUp();
        shipment.MarkOutForDelivery();
        return shipment;
    }

    private static Shipment FailedShipment(int attempts, decimal codExpected = 150_000m)
    {
        var shipment = OutForDeliveryShipment(codExpected);
        for (var i = 0; i < attempts; i++)
        {
            shipment.MarkFailed("Khách không nghe máy");
            if (i < attempts - 1)
                shipment.MarkOutForDelivery();
        }

        return shipment;
    }

    [Fact]
    public void Create_ValidInput_StartsPendingWithZeroCounters()
    {
        var shipment = CreateShipment();

        shipment.Id.Should().NotBeEmpty();
        shipment.Status.Should().Be(ShipmentStatus.Pending);
        shipment.AttemptCount.Should().Be(0);
        shipment.Version.Should().Be(0);
        shipment.CodCollected.Should().Be(0);
        shipment.CourierId.Should().BeNull();
        shipment.DeliveredAt.Should().BeNull();
    }

    [Fact]
    public void Assign_FromPending_SetsCourierAndAssigned()
    {
        var shipment = CreateShipment();

        shipment.Assign(CourierId);

        shipment.Status.Should().Be(ShipmentStatus.Assigned);
        shipment.CourierId.Should().Be(CourierId);
        shipment.Version.Should().Be(1);
    }

    [Fact]
    public void MarkPickedUp_FromAssigned_MovesToPickedUp()
    {
        var shipment = CreateShipment();
        shipment.Assign(CourierId);

        shipment.MarkPickedUp();

        shipment.Status.Should().Be(ShipmentStatus.PickedUp);
        shipment.Version.Should().Be(2);
    }

    [Fact]
    public void MarkOutForDelivery_FromPickedUp_MovesToOutForDelivery()
    {
        var shipment = CreateShipment();
        shipment.Assign(CourierId);
        shipment.MarkPickedUp();

        shipment.MarkOutForDelivery();

        shipment.Status.Should().Be(ShipmentStatus.OutForDelivery);
        shipment.Version.Should().Be(3);
    }

    [Fact]
    public void MarkDelivered_FromOutForDelivery_RecordsCodAndTimestamps()
    {
        var shipment = OutForDeliveryShipment(codExpected: 150_000m);

        shipment.MarkDelivered(120_000m, "https://cdn.smartshop/proof.jpg");

        shipment.Status.Should().Be(ShipmentStatus.Delivered);
        shipment.CodCollected.Should().Be(120_000m);
        shipment.CollectedAt.Should().NotBeNull();
        shipment.DeliveredAt.Should().NotBeNull();
        shipment.ProofImageUrl.Should().Be("https://cdn.smartshop/proof.jpg");
        shipment.Version.Should().Be(4);
    }

    [Fact]
    public void MarkDelivered_WithoutCod_LeavesCollectedAtNull()
    {
        var shipment = OutForDeliveryShipment();

        shipment.MarkDelivered(0m, null);

        shipment.Status.Should().Be(ShipmentStatus.Delivered);
        shipment.CodCollected.Should().Be(0);
        shipment.CollectedAt.Should().BeNull();
        shipment.DeliveredAt.Should().NotBeNull();
    }

    [Fact]
    public void MarkFailed_FromOutForDelivery_IncrementsAttemptAndStoresReason()
    {
        var shipment = OutForDeliveryShipment();

        shipment.MarkFailed("Khách không nghe máy");

        shipment.Status.Should().Be(ShipmentStatus.Failed);
        shipment.AttemptCount.Should().Be(1);
        shipment.FailureReason.Should().Be("Khách không nghe máy");
        shipment.Version.Should().Be(4);
    }

    [Fact]
    public void MarkOutForDelivery_FromFailedUnderLimit_AllowsRetry()
    {
        var shipment = FailedShipment(attempts: 1);

        shipment.CanTransitionTo(ShipmentStatus.OutForDelivery).Should().BeTrue();
        shipment.MarkOutForDelivery();

        shipment.Status.Should().Be(ShipmentStatus.OutForDelivery);
    }

    [Fact]
    public void MarkOutForDelivery_FromFailedAtLimit_ThrowsInvalidTransition()
    {
        var shipment = FailedShipment(attempts: 3);
        shipment.AttemptCount.Should().Be(3);

        shipment.CanTransitionTo(ShipmentStatus.OutForDelivery).Should().BeFalse();

        var act = () => shipment.MarkOutForDelivery();
        act.Should().Throw<ConflictException>()
            .Which.MessageKey.Should().Be("error.delivery_shipment_invalid_transition");
    }

    [Fact]
    public void MarkReturnedToStore_AfterThreeFailures_Succeeds()
    {
        var shipment = FailedShipment(attempts: 3);

        shipment.MarkReturnedToStore();

        shipment.Status.Should().Be(ShipmentStatus.ReturnedToStore);
    }

    [Fact]
    public void MarkReturnedToStore_BeforeThreeFailures_ThrowsInvalidTransition()
    {
        var shipment = FailedShipment(attempts: 1);

        var act = () => shipment.MarkReturnedToStore();
        act.Should().Throw<ConflictException>()
            .Which.MessageKey.Should().Be("error.delivery_shipment_invalid_transition");
    }

    [Fact]
    public void Cancel_FromPending_MovesToCancelled()
    {
        var shipment = CreateShipment();

        shipment.Cancel();

        shipment.Status.Should().Be(ShipmentStatus.Cancelled);
    }

    [Fact]
    public void Cancel_FromAssigned_MovesToCancelled()
    {
        var shipment = CreateShipment();
        shipment.Assign(CourierId);

        shipment.Cancel();

        shipment.Status.Should().Be(ShipmentStatus.Cancelled);
    }

    [Fact]
    public void Cancel_FromPickedUp_ThrowsInvalidTransition()
    {
        var shipment = CreateShipment();
        shipment.Assign(CourierId);
        shipment.MarkPickedUp();

        var act = () => shipment.Cancel();
        act.Should().Throw<ConflictException>()
            .Which.Params.Should().Contain("from", "PickedUp").And.Contain("to", "Cancelled");
    }

    [Fact]
    public void MarkPickedUp_FromPending_SkipsStepsAndThrows()
    {
        var shipment = CreateShipment();

        var act = () => shipment.MarkPickedUp();
        act.Should().Throw<ConflictException>()
            .Which.MessageKey.Should().Be("error.delivery_shipment_invalid_transition");
    }

    [Fact]
    public void MarkOutForDelivery_FromDelivered_TerminalStateThrows()
    {
        var shipment = OutForDeliveryShipment();
        shipment.MarkDelivered(150_000m, null);

        var act = () => shipment.MarkOutForDelivery();
        act.Should().Throw<ConflictException>()
            .Which.MessageKey.Should().Be("error.delivery_shipment_invalid_transition");
    }

    [Fact]
    public void Assign_FromCancelled_TerminalStateThrows()
    {
        var shipment = CreateShipment();
        shipment.Cancel();

        var act = () => shipment.Assign(CourierId);
        act.Should().Throw<ConflictException>()
            .Which.MessageKey.Should().Be("error.delivery_shipment_invalid_transition");
    }

    [Fact]
    public void Assign_EmptyCourierId_ThrowsArgumentException()
    {
        var shipment = CreateShipment();

        var act = () => shipment.Assign(Guid.Empty);
        act.Should().Throw<ArgumentException>().WithParameterName("courierId");
    }

    [Fact]
    public void MarkDelivered_CodOverExpected_ThrowsCodMismatchAndKeepsState()
    {
        var shipment = OutForDeliveryShipment(codExpected: 100_000m);

        var act = () => shipment.MarkDelivered(150_000m, null);
        act.Should().Throw<ConflictException>()
            .Which.MessageKey.Should().Be("error.delivery_cod_mismatch");

        shipment.Status.Should().Be(ShipmentStatus.OutForDelivery);
        shipment.CodCollected.Should().Be(0);
        shipment.Version.Should().Be(3);
    }
}
