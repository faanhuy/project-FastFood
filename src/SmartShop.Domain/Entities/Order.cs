using SmartShop.Domain.Common;
using SmartShop.Domain.Common.Exceptions;
using SmartShop.Domain.Enums;

namespace SmartShop.Domain.Entities;

public class Order : BaseAuditableEntity
{
    public Guid UserId { get; private set; }
    public OrderStatus Status { get; private set; } = OrderStatus.Pending;
    public decimal TotalAmount { get; private set; }
    public string? Notes { get; private set; }
    public decimal OriginalAmount { get; private set; }   // tổng trước giảm(= tổng các items)
    public decimal DiscountAmount { get; private set; }   // số tiền được giảm(= 0 nếu không dùng coupon)
    public string? CouponCode { get; private set; }       // mã đã dùng(nullable)

    public PaymentMethod PaymentMethod { get; private set; } = PaymentMethod.COD;
    public PaymentStatus PaymentStatus { get; private set; } = PaymentStatus.Pending;
    public DateTime? PaidAt { get; private set; }
    public string? VnpayTransactionId { get; private set; }

    public Guid? StoreId { get; private set; }

    public decimal LoyaltyPointsUsed { get; private set; } = 0;  // Points redeemed for discount

    public Guid? ShippingAddressId { get; private set; }
    public string? ShippingStreet { get; private set; }
    public int? ShippingWardId { get; private set; }
    public int? ShippingProvinceId { get; private set; }
    public string? RecipientName { get; private set; }
    public string? RecipientPhone { get; private set; }
    public Ward? ShippingWard { get; private set; }
    public Province? ShippingProvince { get; private set; }

    public DateTime? DeliveredAt { get; private set; }
    public bool IsArchived { get; private set; } = false;

    public User? User { get; private set; }
    public Store? Store { get; private set; }

    private readonly List<OrderItem> _items = [];
    public IReadOnlyCollection<OrderItem> Items => _items.AsReadOnly();

    private Order() { }

    public static Order Create(
        Guid userId,
        string? notes = null,
        string? shippingStreet = null,
        int? shippingWardId = null,
        int? shippingProvinceId = null,
        Guid? shippingAddressId = null)
    {
        return new Order
        {
            UserId = userId,
            Notes = notes,
            ShippingStreet = shippingStreet,
            ShippingWardId = shippingWardId,
            ShippingProvinceId = shippingProvinceId,
            ShippingAddressId = shippingAddressId
        };
    }

    public void SetStoreId(Guid storeId)
    {
        if (storeId == Guid.Empty)
            throw new ConflictException("validation.store_id_invalid", null);
        StoreId = storeId;
    }

    public void SetPaymentMethod(PaymentMethod method)
    {
        PaymentMethod = method;
    }

    // Snapshot người nhận ngay lúc đặt hàng: address của user có thể bị sửa/xóa về sau, còn đơn đã giao
    // phải giữ đúng tên/SĐT mà shipper đã dùng.
    public void SetRecipient(string? name, string? phone)
    {
        RecipientName = name;
        RecipientPhone = phone;
    }

    public void MarkAsPaid(string transactionId, DateTime paidAt)
    {
        PaymentStatus = PaymentStatus.Paid;
        Status = OrderStatus.Confirmed;
        VnpayTransactionId = transactionId;
        PaidAt = paidAt;
    }

    /// <summary>
    /// Khách trả tiền COD khi nhận hàng: chỉ cập nhật thanh toán, KHÔNG đổi Order.Status
    /// (khác <see cref="MarkAsPaid"/> dùng cho thanh toán trước, vốn đặt đơn về Confirmed).
    /// Idempotent để event giao lại không ghi đè mốc thời gian.
    /// </summary>
    public void MarkCodPaid(decimal amount, DateTime paidAt)
    {
        ArgumentOutOfRangeException.ThrowIfNegative(amount);
        if (PaymentStatus == PaymentStatus.Paid)
            return;

        PaymentStatus = PaymentStatus.Paid;
        VnpayTransactionId = $"COD-{Id:N}";
        PaidAt = paidAt;
    }

    public void MarkPaymentFailed()
    {
        PaymentStatus = PaymentStatus.Failed;
    }

    public void AddItem(OrderItem item)
    {
        _items.Add(item);
        RecalculateTotal();
    }

    private void RecalculateTotal()
    {
        OriginalAmount = _items.Sum(i => i.UnitPrice * i.Quantity);
        TotalAmount = OriginalAmount - DiscountAmount;
    }

    public void UpdateStatus(OrderStatus status)
    {
        if (status == Status)
            return;

        if (!CanTransitionTo(status))
            throw new ConflictException("error.order_status_transition_invalid", null);

        Status = status;
    }

    // Cancelled/Refunded là trạng thái cuối: đơn đã hủy đã trả tồn + nhả giữ chỗ nên không được "sống lại",
    // nếu không đơn giao đi mà kho không bị trừ. Đơn đang xử lý chỉ đi tiến hoặc hủy; sau khi giao
    // chỉ còn nhánh trả hàng/hoàn tiền. Riêng Shipped → Returned hợp lệ vì đơn giao thất bại 3 lần thì
    // hàng quay về store, chưa tới tay người nhận nên không đi qua Delivered.
    private bool CanTransitionTo(OrderStatus target) => Status switch
    {
        OrderStatus.Pending or OrderStatus.Confirmed or OrderStatus.Processing =>
            target == OrderStatus.Cancelled || (target > Status && target <= OrderStatus.Delivered),
        OrderStatus.Shipped =>
            target == OrderStatus.Cancelled || target == OrderStatus.Delivered || target == OrderStatus.Returned,
        OrderStatus.Delivered => target is OrderStatus.Returned or OrderStatus.Refunded,
        OrderStatus.Returned => target == OrderStatus.Refunded,
        _ => false
    };

    public void SetDeliveredAt(DateTime deliveredAt)
    {
        DeliveredAt = deliveredAt;
    }

    public void ApplyCoupon(string couponCode, decimal discountAmount)
    {
        CouponCode = couponCode;
        DiscountAmount = discountAmount;
        TotalAmount = OriginalAmount - DiscountAmount;
    }

    public void ApplyLoyaltyDiscount(decimal loyaltyDiscountVnd, decimal pointsUsed)
    {
        TotalAmount -= loyaltyDiscountVnd;
        if (TotalAmount < 0) TotalAmount = 0;
        LoyaltyPointsUsed = pointsUsed;
    }

    public void Cancel()
    {
        if (Status == OrderStatus.Shipped || Status == OrderStatus.Delivered)
            throw new ConflictException("error.order_cancel_invalid_status", null);

        Status = OrderStatus.Cancelled;
    }

    public void Archive()
    {
        IsArchived = true;
    }
}

