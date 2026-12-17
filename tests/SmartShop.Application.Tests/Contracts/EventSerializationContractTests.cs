using System.Text.Json;
using FluentAssertions;
using SmartShop.Contracts.Events;
using Xunit;

namespace SmartShop.Application.Tests.Contracts;

/// <summary>
/// Khoá contract serialize giữa producer (Core) và consumer (Notification/Inventory):
/// producer luôn dùng <c>JsonSerializer.Serialize(e)</c> mặc định → PascalCase,
/// consumer đọc bằng <c>new JsonSerializerOptions(JsonSerializerDefaults.Web)</c>.
/// Đổi một trong hai phía sẽ làm các test này đỏ.
/// </summary>
public class EventSerializationContractTests
{
    private static readonly JsonSerializerOptions ConsumerOptions = new(JsonSerializerDefaults.Web);

    [Fact]
    public void OrderPlaced_DefaultSerialize_UsesPascalCaseAndRoundTrips()
    {
        var orderId = Guid.NewGuid();
        var userId = Guid.NewGuid();
        var storeId = Guid.NewGuid();
        var productId = Guid.NewGuid();
        var occurredAt = new DateTime(2026, 12, 14, 8, 30, 0, DateTimeKind.Utc);

        var evt = new OrderPlacedIntegrationEvent(
            orderId,
            userId,
            storeId,
            250_000m,
            "buyer@test.com",
            "Nguyen Van A",
            [new OrderItemEventDto(productId, "Cà phê rang xay", 2, 125_000m)],
            occurredAt);

        var payload = JsonSerializer.Serialize(evt);

        payload.Should().Contain("\"OrderId\":");
        payload.Should().Contain("\"UserId\":");
        payload.Should().Contain("\"TotalAmount\":");
        payload.Should().Contain("\"UserEmail\":");
        payload.Should().NotContain("\"orderId\":");

        var roundTripped = JsonSerializer.Deserialize<OrderPlacedIntegrationEvent>(payload, ConsumerOptions);

        roundTripped.Should().NotBeNull();
        roundTripped!.OrderId.Should().Be(orderId);
        roundTripped.UserId.Should().Be(userId);
        roundTripped.StoreId.Should().Be(storeId);
        roundTripped.TotalAmount.Should().Be(250_000m);
        roundTripped.UserEmail.Should().Be("buyer@test.com");
        roundTripped.UserName.Should().Be("Nguyen Van A");
        roundTripped.OccurredAt.Should().Be(occurredAt);
        roundTripped.Items.Should().ContainSingle();
        roundTripped.Items[0].ProductId.Should().Be(productId);
        roundTripped.Items[0].ProductName.Should().Be("Cà phê rang xay");
        roundTripped.Items[0].Quantity.Should().Be(2);
        roundTripped.Items[0].UnitPrice.Should().Be(125_000m);
    }

    [Fact]
    public void OrderCancelled_DefaultSerialize_UsesPascalCaseAndRoundTrips()
    {
        var orderId = Guid.NewGuid();
        var userId = Guid.NewGuid();
        var occurredAt = new DateTime(2026, 12, 14, 9, 0, 0, DateTimeKind.Utc);

        var evt = new OrderCancelledIntegrationEvent(
            orderId,
            userId,
            "buyer@test.com",
            "Nguyen Van A",
            occurredAt);

        var payload = JsonSerializer.Serialize(evt);

        payload.Should().Contain("\"OrderId\":");
        payload.Should().Contain("\"UserId\":");
        payload.Should().Contain("\"UserEmail\":");
        payload.Should().NotContain("\"orderId\":");

        var roundTripped = JsonSerializer.Deserialize<OrderCancelledIntegrationEvent>(payload, ConsumerOptions);

        roundTripped.Should().NotBeNull();
        roundTripped!.OrderId.Should().Be(orderId);
        roundTripped.UserId.Should().Be(userId);
        roundTripped.UserEmail.Should().Be("buyer@test.com");
        roundTripped.UserName.Should().Be("Nguyen Van A");
        roundTripped.OccurredAt.Should().Be(occurredAt);
    }

    [Fact]
    public void PaymentCompleted_DefaultSerialize_UsesPascalCaseAndRoundTrips()
    {
        var orderId = Guid.NewGuid();
        var userId = Guid.NewGuid();
        var occurredAt = new DateTime(2026, 12, 14, 9, 15, 0, DateTimeKind.Utc);

        var evt = new PaymentCompletedIntegrationEvent(
            orderId,
            userId,
            "buyer@test.com",
            "Nguyen Van A",
            "VNP-123456",
            250_000m,
            "VNPay",
            occurredAt);

        var payload = JsonSerializer.Serialize(evt);

        payload.Should().Contain("\"OrderId\":");
        payload.Should().Contain("\"TransactionId\":");
        payload.Should().Contain("\"Amount\":");
        payload.Should().Contain("\"Method\":");
        payload.Should().NotContain("\"orderId\":");

        var roundTripped = JsonSerializer.Deserialize<PaymentCompletedIntegrationEvent>(payload, ConsumerOptions);

        roundTripped.Should().NotBeNull();
        roundTripped!.OrderId.Should().Be(orderId);
        roundTripped.UserId.Should().Be(userId);
        roundTripped.UserEmail.Should().Be("buyer@test.com");
        roundTripped.TransactionId.Should().Be("VNP-123456");
        roundTripped.Amount.Should().Be(250_000m);
        roundTripped.Method.Should().Be("VNPay");
        roundTripped.OccurredAt.Should().Be(occurredAt);
    }

    [Fact]
    public void PaymentFailed_DefaultSerialize_UsesPascalCaseAndRoundTrips()
    {
        var orderId = Guid.NewGuid();
        var userId = Guid.NewGuid();
        var occurredAt = new DateTime(2026, 12, 14, 9, 30, 0, DateTimeKind.Utc);

        var evt = new PaymentFailedIntegrationEvent(
            orderId,
            userId,
            "buyer@test.com",
            "Nguyen Van A",
            "Số dư không đủ",
            occurredAt);

        var payload = JsonSerializer.Serialize(evt);

        payload.Should().Contain("\"OrderId\":");
        payload.Should().Contain("\"Reason\":");
        payload.Should().NotContain("\"orderId\":");

        var roundTripped = JsonSerializer.Deserialize<PaymentFailedIntegrationEvent>(payload, ConsumerOptions);

        roundTripped.Should().NotBeNull();
        roundTripped!.OrderId.Should().Be(orderId);
        roundTripped.UserId.Should().Be(userId);
        roundTripped.UserEmail.Should().Be("buyer@test.com");
        roundTripped.Reason.Should().Be("Số dư không đủ");
        roundTripped.OccurredAt.Should().Be(occurredAt);
    }

    [Fact]
    public void StoreStockChanged_DefaultSerialize_UsesPascalCaseAndRoundTrips()
    {
        var eventId = Guid.NewGuid();
        var storeId = Guid.NewGuid();
        var productId = Guid.NewGuid();
        var sizeId = Guid.NewGuid();
        var occurredAt = new DateTime(2026, 12, 14, 10, 0, 0, DateTimeKind.Utc);

        var evt = new StoreStockChangedIntegrationEvent(
            eventId,
            occurredAt,
            [
                new StoreStockLine(storeId, productId, sizeId, "SKU-001", 42),
                new StoreStockLine(storeId, productId, null, "SKU-001", 100)
            ]);

        var payload = JsonSerializer.Serialize(evt);

        payload.Should().Contain("\"EventId\":");
        payload.Should().Contain("\"OccurredAt\":");
        payload.Should().Contain("\"Lines\":");
        payload.Should().Contain("\"Quantity\":");
        payload.Should().NotContain("\"eventId\":");

        var roundTripped = JsonSerializer.Deserialize<StoreStockChangedIntegrationEvent>(payload, ConsumerOptions);

        roundTripped.Should().NotBeNull();
        roundTripped!.EventId.Should().Be(eventId);
        roundTripped.OccurredAt.Should().Be(occurredAt);
        roundTripped.Lines.Should().HaveCount(2);
        roundTripped.Lines[0].StoreId.Should().Be(storeId);
        roundTripped.Lines[0].ProductId.Should().Be(productId);
        roundTripped.Lines[0].SizeId.Should().Be(sizeId);
        roundTripped.Lines[0].Sku.Should().Be("SKU-001");
        roundTripped.Lines[0].Quantity.Should().Be(42);
        roundTripped.Lines[1].SizeId.Should().BeNull();
        roundTripped.Lines[1].Quantity.Should().Be(100);
    }

    [Fact]
    public void OrderReadyForDelivery_DefaultSerialize_UsesPascalCaseAndRoundTrips()
    {
        var eventId = Guid.NewGuid();
        var orderId = Guid.NewGuid();
        var userId = Guid.NewGuid();
        var storeId = Guid.NewGuid();
        var occurredAt = new DateTime(2026, 12, 14, 11, 0, 0, DateTimeKind.Utc);

        var evt = new OrderReadyForDeliveryIntegrationEvent(
            eventId,
            orderId,
            userId,
            storeId,
            "1A2B3C4D",
            250_000m,
            "Nguyen Van A",
            "0901234567",
            "123 Đường Lê Lợi",
            "Phường 1",
            "TP.HCM",
            3,
            250_000m,
            occurredAt);

        var payload = JsonSerializer.Serialize(evt);

        payload.Should().Contain("\"EventId\":");
        payload.Should().Contain("\"OrderId\":");
        payload.Should().Contain("\"CodAmount\":");
        payload.Should().Contain("\"RecipientPhone\":");
        payload.Should().NotContain("\"eventId\":");

        var roundTripped = JsonSerializer.Deserialize<OrderReadyForDeliveryIntegrationEvent>(payload, ConsumerOptions);

        roundTripped.Should().NotBeNull();
        roundTripped!.EventId.Should().Be(eventId);
        roundTripped.OrderId.Should().Be(orderId);
        roundTripped.UserId.Should().Be(userId);
        roundTripped.StoreId.Should().Be(storeId);
        roundTripped.OrderCode.Should().Be("1A2B3C4D");
        roundTripped.CodAmount.Should().Be(250_000m);
        roundTripped.RecipientName.Should().Be("Nguyen Van A");
        roundTripped.RecipientPhone.Should().Be("0901234567");
        roundTripped.AddressLine.Should().Be("123 Đường Lê Lợi");
        roundTripped.WardName.Should().Be("Phường 1");
        roundTripped.ProvinceName.Should().Be("TP.HCM");
        roundTripped.ItemCount.Should().Be(3);
        roundTripped.TotalAmount.Should().Be(250_000m);
        roundTripped.OccurredAt.Should().Be(occurredAt);

        // WardName/ProvinceName nullable: null phải round-trip được.
        var nullableEvt = evt with { WardName = null, ProvinceName = null };
        var nullableRoundTrip = JsonSerializer.Deserialize<OrderReadyForDeliveryIntegrationEvent>(
            JsonSerializer.Serialize(nullableEvt), ConsumerOptions);
        nullableRoundTrip!.WardName.Should().BeNull();
        nullableRoundTrip.ProvinceName.Should().BeNull();
    }

    [Fact]
    public void ShipmentStatusChanged_DefaultSerialize_UsesPascalCaseAndRoundTrips()
    {
        var eventId = Guid.NewGuid();
        var shipmentId = Guid.NewGuid();
        var orderId = Guid.NewGuid();
        var occurredAt = new DateTime(2026, 12, 14, 12, 0, 0, DateTimeKind.Utc);

        var evt = new ShipmentStatusChangedIntegrationEvent(
            eventId,
            shipmentId,
            orderId,
            "SHP-20261214-0001",
            "OutForDelivery",
            "Delivered",
            1,
            250_000m,
            250_000m,
            null,
            "https://cdn.smartshop/proof.jpg",
            occurredAt);

        var payload = JsonSerializer.Serialize(evt);

        payload.Should().Contain("\"EventId\":");
        payload.Should().Contain("\"ShipmentId\":");
        payload.Should().Contain("\"FromStatus\":");
        payload.Should().Contain("\"CodCollected\":");
        payload.Should().NotContain("\"eventId\":");

        var roundTripped = JsonSerializer.Deserialize<ShipmentStatusChangedIntegrationEvent>(payload, ConsumerOptions);

        roundTripped.Should().NotBeNull();
        roundTripped!.EventId.Should().Be(eventId);
        roundTripped.ShipmentId.Should().Be(shipmentId);
        roundTripped.OrderId.Should().Be(orderId);
        roundTripped.ShipmentCode.Should().Be("SHP-20261214-0001");
        roundTripped.FromStatus.Should().Be("OutForDelivery");
        roundTripped.ToStatus.Should().Be("Delivered");
        roundTripped.AttemptCount.Should().Be(1);
        roundTripped.CodExpected.Should().Be(250_000m);
        roundTripped.CodCollected.Should().Be(250_000m);
        roundTripped.FailureReason.Should().BeNull();
        roundTripped.ProofImageUrl.Should().Be("https://cdn.smartshop/proof.jpg");
        roundTripped.OccurredAt.Should().Be(occurredAt);

        // FailureReason/ProofImageUrl nullable: null phải round-trip được.
        var nullableEvt = evt with { FailureReason = "Khách không nghe máy", ProofImageUrl = null };
        var nullableRoundTrip = JsonSerializer.Deserialize<ShipmentStatusChangedIntegrationEvent>(
            JsonSerializer.Serialize(nullableEvt), ConsumerOptions);
        nullableRoundTrip!.FailureReason.Should().Be("Khách không nghe máy");
        nullableRoundTrip.ProofImageUrl.Should().BeNull();
    }
}
