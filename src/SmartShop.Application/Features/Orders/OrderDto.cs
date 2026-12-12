namespace SmartShop.Application.Features.Orders;

public class OrderItemComponentDto
{
    public Guid ProductId { get; init; }
    public string ProductName { get; init; } = string.Empty;
    public string? ProductImageUrl { get; init; }
    public Guid? SizeId { get; init; }
    public string? SizeLabel { get; init; }
    public int QuantityPerCombo { get; init; }
    public int TotalQuantity { get; init; }
    public decimal UnitPriceSnapshot { get; init; }
}

public class OrderItemDto
{
    public string ItemType { get; init; } = "Product";
    public Guid? ProductId { get; init; }
    public Guid? ComboId { get; init; }
    public string ProductName { get; init; } = string.Empty;
    public string? ProductSlug { get; init; }
    public string? ProductImageUrl { get; init; }
    public int Quantity { get; init; }
    public decimal UnitPrice { get; init; }
    public decimal SubTotal { get; init; }
    public Guid? SizeId { get; init; }
    public string? SizeLabel { get; init; }
    public decimal? OriginalUnitPrice { get; init; }
    public List<OrderItemComponentDto> Components { get; init; } = [];
}

public class OrderDto
{
    public Guid Id { get; init; }
    public Guid UserId { get; init; }
    public string UserName { get; init; } = string.Empty;
    public string Status { get; init; } = string.Empty;
    public decimal TotalAmount { get; init; }
    public decimal DiscountAmount { get; init; }
    public decimal OriginalAmount { get; init; }
    public decimal LoyaltyPointsUsed { get; init; }
    public string ShippingAddress { get; init; } = string.Empty;
    public Guid? ShippingAddressId { get; init; }
    public string? ShippingStreet { get; init; }
    public int? ShippingWardId { get; init; }
    public int? ShippingProvinceId { get; init; }
    public string? ShippingWardName { get; init; }
    public string? ShippingProvinceName { get; init; }
    public string? Notes { get; init; }
    public string? CouponCode { get; init; }
    public string PaymentMethod { get; init; } = string.Empty;
    public string PaymentStatus { get; init; } = string.Empty;
    public DateTime? PaidAt { get; init; }
    public string? VnpayTransactionId { get; init; }
    public List<OrderItemDto> Items { get; init; } = [];
    public DateTime CreatedAt { get; init; }
}
