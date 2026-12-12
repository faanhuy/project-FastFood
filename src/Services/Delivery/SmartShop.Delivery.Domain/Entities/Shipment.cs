using SmartShop.Delivery.Domain.Common;
using SmartShop.Delivery.Domain.Common.Exceptions;
using SmartShop.Delivery.Domain.Enums;

namespace SmartShop.Delivery.Domain.Entities;

public class Shipment : BaseAuditableEntity
{
    private const int MaxDeliveryAttempts = 3;

    private Shipment() { }

    public Guid OrderId { get; private set; }
    public Guid StoreId { get; private set; }

    /// <summary>User đặt đơn (từ event của Core) — dùng để chặn khách xem vận đơn của người khác.</summary>
    public Guid? CustomerUserId { get; private set; }
    public string Code { get; private set; } = string.Empty;
    public ShipmentStatus Status { get; private set; }
    public Guid? CourierId { get; private set; }

    // Snapshot người nhận (PII — không đưa vào log/message key)
    public string RecipientName { get; private set; } = string.Empty;
    public string RecipientPhone { get; private set; } = string.Empty;
    public string AddressLine { get; private set; } = string.Empty;
    public string? WardName { get; private set; }
    public string? ProvinceName { get; private set; }

    public decimal CodExpected { get; private set; }
    public decimal CodCollected { get; private set; }
    public DateTime? CollectedAt { get; private set; }
    public DateTime? DeliveredAt { get; private set; }
    public string? ProofImageUrl { get; private set; }
    public int AttemptCount { get; private set; }
    public string? FailureReason { get; private set; }
    public long Version { get; private set; }   // optimistic concurrency

    public static Shipment Create(
        Guid orderId,
        Guid storeId,
        string code,
        string recipientName,
        string recipientPhone,
        string addressLine,
        string? wardName,
        string? provinceName,
        decimal codExpected,
        Guid? customerUserId = null)
    {
        if (orderId == Guid.Empty)
            throw new ArgumentException("OrderId is required.", nameof(orderId));
        if (storeId == Guid.Empty)
            throw new ArgumentException("StoreId is required.", nameof(storeId));
        ArgumentException.ThrowIfNullOrWhiteSpace(code);
        ArgumentException.ThrowIfNullOrWhiteSpace(recipientName);
        ArgumentException.ThrowIfNullOrWhiteSpace(recipientPhone);
        ArgumentException.ThrowIfNullOrWhiteSpace(addressLine);
        ArgumentOutOfRangeException.ThrowIfNegative(codExpected);

        return new Shipment
        {
            OrderId = orderId,
            StoreId = storeId,
            CustomerUserId = customerUserId,
            Code = code,
            Status = ShipmentStatus.Pending,
            RecipientName = recipientName,
            RecipientPhone = recipientPhone,
            AddressLine = addressLine,
            WardName = wardName,
            ProvinceName = provinceName,
            CodExpected = codExpected,
            CodCollected = 0,
            AttemptCount = 0,
            Version = 0
        };
    }

    // Public để API/UI hỏi trước khi hiển thị nút thao tác; dùng lại đúng luật của EnsureTransitionAllowed.
    public bool CanTransitionTo(ShipmentStatus next)
    {
        try
        {
            EnsureTransitionAllowed(next);
            return true;
        }
        catch (ConflictException)
        {
            return false;
        }
    }

    public void Assign(Guid courierId)
    {
        if (courierId == Guid.Empty)
            throw new ArgumentException("CourierId is required.", nameof(courierId));

        EnsureTransitionAllowed(ShipmentStatus.Assigned);
        CourierId = courierId;
        Status = ShipmentStatus.Assigned;
        Version++;
    }

    public void MarkPickedUp()
    {
        EnsureTransitionAllowed(ShipmentStatus.PickedUp);
        Status = ShipmentStatus.PickedUp;
        Version++;
    }

    public void MarkOutForDelivery()
    {
        EnsureTransitionAllowed(ShipmentStatus.OutForDelivery);
        Status = ShipmentStatus.OutForDelivery;
        Version++;
    }

    public void MarkDelivered(decimal codCollected, string? proofImageUrl)
    {
        EnsureTransitionAllowed(ShipmentStatus.Delivered);

        ArgumentOutOfRangeException.ThrowIfNegative(codCollected);
        if (codCollected > CodExpected)
            throw new ConflictException("error.delivery_cod_mismatch",
                new Dictionary<string, string>
                {
                    ["expected"] = CodExpected.ToString(),
                    ["collected"] = codCollected.ToString()
                });

        var now = DateTime.UtcNow;
        CodCollected = codCollected;
        ProofImageUrl = proofImageUrl;
        DeliveredAt = now;
        if (codCollected > 0)
            CollectedAt = now;

        Status = ShipmentStatus.Delivered;
        Version++;
    }

    public void MarkFailed(string reason)
    {
        ArgumentException.ThrowIfNullOrWhiteSpace(reason);

        EnsureTransitionAllowed(ShipmentStatus.Failed);
        AttemptCount++;
        FailureReason = reason;
        Status = ShipmentStatus.Failed;
        Version++;
    }

    public void MarkReturnedToStore()
    {
        EnsureTransitionAllowed(ShipmentStatus.ReturnedToStore);
        Status = ShipmentStatus.ReturnedToStore;
        Version++;
    }

    public void Cancel()
    {
        EnsureTransitionAllowed(ShipmentStatus.Cancelled);
        Status = ShipmentStatus.Cancelled;
        Version++;
    }

    // Nơi duy nhất quyết định transition hợp lệ hay không.
    private void EnsureTransitionAllowed(ShipmentStatus next)
    {
        var allowed = (Status, next) switch
        {
            (ShipmentStatus.Pending, ShipmentStatus.Assigned) => true,
            (ShipmentStatus.Pending, ShipmentStatus.Cancelled) => true,
            (ShipmentStatus.Assigned, ShipmentStatus.PickedUp) => true,
            (ShipmentStatus.Assigned, ShipmentStatus.Cancelled) => true,
            (ShipmentStatus.PickedUp, ShipmentStatus.OutForDelivery) => true,
            (ShipmentStatus.PickedUp, ShipmentStatus.ReturnedToStore) => true,   // courier mang hàng về store
            (ShipmentStatus.OutForDelivery, ShipmentStatus.Delivered) => true,
            (ShipmentStatus.OutForDelivery, ShipmentStatus.Failed) => true,
            (ShipmentStatus.Failed, ShipmentStatus.OutForDelivery) => AttemptCount < MaxDeliveryAttempts,
            (ShipmentStatus.Failed, ShipmentStatus.ReturnedToStore) => AttemptCount >= MaxDeliveryAttempts,
            _ => false   // mọi đường ra khỏi terminal (Delivered, ReturnedToStore, Cancelled) đều bị chặn
        };

        if (!allowed)
            throw new ConflictException("error.delivery_shipment_invalid_transition",
                new Dictionary<string, string>
                {
                    ["from"] = Status.ToString(),
                    ["to"] = next.ToString()
                });
    }
}
