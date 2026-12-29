using FluentAssertions;
using MediatR;
using Microsoft.Extensions.Logging.Abstractions;
using Moq;
using SmartShop.Application.Common.Interfaces;
using SmartShop.Domain.Common.Exceptions;
using Xunit;
using SmartShop.Application.Features.Orders.Commands.PlaceOrder;
using SmartShop.Application.Interfaces;
using SmartShop.Contracts.Events;
using SmartShop.Domain.Entities;
using SmartShop.Domain.Enums;
using SmartShop.Domain.Interfaces;
using System.Text.Json;
using CartEntity = SmartShop.Domain.Entities.Cart;

namespace SmartShop.Application.Tests.Orders;

public class PlaceOrderCommandHandlerTests
{
    private readonly Mock<ICartRepository> _cartRepo = new();
    private readonly Mock<IOrderRepository> _orderRepo = new();
    private readonly Mock<IProductRepository> _productRepo = new();
    private readonly Mock<IStoreRepository> _storeRepo = new();
    private readonly Mock<IStoreInventoryRepository> _storeInventoryRepo = new();
    private readonly Mock<IStoreSizeInventoryRepository> _storeSizeInventoryRepo = new();
    private readonly Mock<ICouponRepository> _couponRepo = new();
    private readonly Mock<ICouponUsageRepository> _couponUsageRepo = new();
    private readonly Mock<IUserRepository> _userRepo = new();
    private readonly Mock<IUserAddressRepository> _userAddressRepo = new();
    private readonly Mock<IPriceCampaignRepository> _priceCampaignRepo = new();
    private readonly Mock<IFlashSaleRepository> _flashSaleRepo = new();
    private readonly Mock<IOrderFlashSaleUsageRepository> _orderFlashSaleUsageRepo = new();
    private readonly Mock<ILoyaltyRepository> _loyaltyRepo = new();
    private readonly Mock<IOutboxRepository> _outboxRepo = new();
    private readonly Mock<IUnitOfWork> _uow = new();
    private readonly Mock<IMediator> _mediator = new();
    private readonly Mock<IInventoryClient> _inventoryClient = InventoryTestDoubles.ReservingClient();
    private readonly Mock<IDistributedLock> _distributedLock = InventoryTestDoubles.GrantingLock();
    private readonly Guid _storeId = Guid.NewGuid();
    private readonly Guid _addressId = Guid.NewGuid();

    public PlaceOrderCommandHandlerTests()
    {
        _priceCampaignRepo
            .Setup(r => r.GetEffectivePriceItemsAsync(
                It.IsAny<Guid>(),
                It.IsAny<IEnumerable<(Guid, Guid?)>>(),
                It.IsAny<DateTime>(),
                It.IsAny<CancellationToken>()))
            .ReturnsAsync(new Dictionary<(Guid, Guid?), (int, decimal)>());

        _flashSaleRepo
            .Setup(r => r.GetActiveByProductIdAsync(
                It.IsAny<Guid>(),
                It.IsAny<DateTime>(),
                It.IsAny<CancellationToken>()))
            .ReturnsAsync((FlashSale?)null);
    }

    private PlaceOrderCommandHandler CreateHandler() =>
        new(_cartRepo.Object, _orderRepo.Object, _productRepo.Object,
            _storeRepo.Object, _storeInventoryRepo.Object, _storeSizeInventoryRepo.Object,
            _couponRepo.Object, _couponUsageRepo.Object,
            _userRepo.Object, _userAddressRepo.Object,
            _priceCampaignRepo.Object,
            _flashSaleRepo.Object,
            _orderFlashSaleUsageRepo.Object,
            _loyaltyRepo.Object,
            _outboxRepo.Object,
            _uow.Object, _mediator.Object,
            _inventoryClient.Object, _distributedLock.Object, NullLogger<PlaceOrderCommandHandler>.Instance,
            Mock.Of<IOrderNotifyService>(),
            Mock.Of<IDeliveryDispatchService>());

    private PlaceOrderCommand ValidCommand(Guid userId, string? couponCode = null) =>
        new(userId, _storeId, _addressId, null, couponCode);

    private void SetupActiveStore()
    {
        var store = Store.Create("Store", "0901234567");
        _storeRepo.Setup(r => r.GetByIdAsync(_storeId, default)).ReturnsAsync(store);
    }

    private void SetupInventory(Guid productId, int quantity)
    {
        var inventory = StoreInventory.Create(_storeId, productId, quantity);
        _storeInventoryRepo
            .Setup(r => r.GetByStoreAndProductsAsync(_storeId, It.IsAny<IEnumerable<Guid>>(), default))
            .ReturnsAsync(new[] { inventory });
    }

    private void SetupDefaultAddress()
    {
        var address = UserAddress.Create(
            Guid.NewGuid(), "Home", "Test User", "0901234567",
            "123 Main St", null, null);
        _userAddressRepo.Setup(r => r.GetByIdAsync(_addressId, default)).ReturnsAsync(address);
    }

    [Fact]
    public async Task Handle_ValidCart_CreatesOrderAndReturnsDto()
    {
        var userId = Guid.NewGuid();
        var productId = Guid.NewGuid();
        var cart = CartEntity.Create(userId);
        cart.AddItem(productId, "Laptop", null, 2, 100m);
        var product = Product.Create("Laptop", "Desc", 100m, Guid.NewGuid(), "laptop");

        _cartRepo.Setup(r => r.GetByUserIdAsync(userId, default)).ReturnsAsync(cart);
        _productRepo.Setup(r => r.GetByIdAsync(productId, default)).ReturnsAsync(product);
        SetupActiveStore();
        SetupInventory(productId, 10);
        SetupDefaultAddress();
        _uow.Setup(u => u.SaveChangesAsync(default)).ReturnsAsync(1);

        var result = await CreateHandler().Handle(ValidCommand(userId), default);

        result.Should().NotBeNull();
        result.UserId.Should().Be(userId);
        result.TotalAmount.Should().Be(200m);
    }

    [Fact]
    public async Task Handle_WithRedeemedPoints_AddsPointTransactionExplicitly()
    {
        var userId = Guid.NewGuid();
        var productId = Guid.NewGuid();
        var cart = CartEntity.Create(userId);
        cart.AddItem(productId, "Laptop", null, 5, 100m); // 500đ → trần 30% = 150đ
        var product = Product.Create("Laptop", "Desc", 100m, Guid.NewGuid(), "laptop");

        _cartRepo.Setup(r => r.GetByUserIdAsync(userId, default)).ReturnsAsync(cart);
        _productRepo.Setup(r => r.GetByIdAsync(productId, default)).ReturnsAsync(product);
        SetupActiveStore();
        SetupInventory(productId, 10);
        SetupDefaultAddress();
        _uow.Setup(u => u.SaveChangesAsync(default)).ReturnsAsync(1);

        var account = LoyaltyAccount.Create(userId);
        account.EarnPoints(50m, Guid.NewGuid());
        _loyaltyRepo.Setup(r => r.GetByUserIdAsync(userId, default)).ReturnsAsync(account);

        await CreateHandler().Handle(
            new PlaceOrderCommand(userId, _storeId, _addressId, null, null, UsePoints: 10), default);

        // Phải Add tường minh, nếu không EF coi PointTransaction là Modified và UPDATE 0 row.
        _loyaltyRepo.Verify(r => r.AddTransactionAsync(
            It.Is<PointTransaction>(p => p.Type == PointTransactionType.Redeem && p.Points == 10m),
            It.IsAny<CancellationToken>()), Times.Once);
    }

    [Fact]
    public async Task Handle_CartNotFound_ThrowsNotFoundException()
    {
        var userId = Guid.NewGuid();
        _cartRepo.Setup(r => r.GetByUserIdAsync(userId, default)).ReturnsAsync((CartEntity?)null);

        var act = () => CreateHandler().Handle(ValidCommand(userId), default);

        await act.Should().ThrowAsync<NotFoundException>();
    }

    [Fact]
    public async Task Handle_EmptyCart_ThrowsConflictException()
    {
        var userId = Guid.NewGuid();
        var cart = CartEntity.Create(userId); // no items
        _cartRepo.Setup(r => r.GetByUserIdAsync(userId, default)).ReturnsAsync(cart);

        var act = () => CreateHandler().Handle(ValidCommand(userId), default);

        await act.Should().ThrowAsync<ConflictException>();
    }

    [Fact]
    public async Task Handle_InactiveProduct_ThrowsConflictException()
    {
        var userId = Guid.NewGuid();
        var productId = Guid.NewGuid();
        var cart = CartEntity.Create(userId);
        cart.AddItem(productId, "Laptop", null, 1, 100m);
        var product = Product.Create("Laptop", "Desc", 100m, Guid.NewGuid(), "laptop");
        product.Deactivate();

        _cartRepo.Setup(r => r.GetByUserIdAsync(userId, default)).ReturnsAsync(cart);
        SetupActiveStore();
        _productRepo.Setup(r => r.GetByIdAsync(productId, default)).ReturnsAsync(product);

        var act = () => CreateHandler().Handle(ValidCommand(userId), default);

        await act.Should().ThrowAsync<ConflictException>();
    }

    [Fact]
    public async Task Handle_InsufficientStock_ThrowsConflictException()
    {
        var userId = Guid.NewGuid();
        var productId = Guid.NewGuid();
        var cart = CartEntity.Create(userId);
        cart.AddItem(productId, "Laptop", null, 5, 100m);
        var product = Product.Create("Laptop", "Desc", 100m, Guid.NewGuid(), "laptop");

        _cartRepo.Setup(r => r.GetByUserIdAsync(userId, default)).ReturnsAsync(cart);
        _productRepo.Setup(r => r.GetByIdAsync(productId, default)).ReturnsAsync(product);
        SetupActiveStore();
        SetupInventory(productId, 2); // only 2 in stock

        var act = () => CreateHandler().Handle(ValidCommand(userId), default);

        await act.Should().ThrowAsync<ConflictException>();
    }

    [Fact]
    public async Task Handle_ValidCart_ReducesInventoryStock()
    {
        var userId = Guid.NewGuid();
        var productId = Guid.NewGuid();
        var cart = CartEntity.Create(userId);
        cart.AddItem(productId, "Laptop", null, 2, 100m);
        var product = Product.Create("Laptop", "Desc", 100m, Guid.NewGuid(), "laptop");
        var inventory = StoreInventory.Create(_storeId, productId, 10);

        _cartRepo.Setup(r => r.GetByUserIdAsync(userId, default)).ReturnsAsync(cart);
        _productRepo.Setup(r => r.GetByIdAsync(productId, default)).ReturnsAsync(product);
        SetupActiveStore();
        _storeInventoryRepo
            .Setup(r => r.GetByStoreAndProductsAsync(_storeId, It.IsAny<IEnumerable<Guid>>(), default))
            .ReturnsAsync(new[] { inventory });
        SetupDefaultAddress();
        _uow.Setup(u => u.SaveChangesAsync(default)).ReturnsAsync(1);

        await CreateHandler().Handle(ValidCommand(userId), default);

        inventory.Quantity.Should().Be(8); // 10 - 2
    }

    [Fact]
    public async Task Handle_ValidCart_ClearsCartAfterOrder()
    {
        var userId = Guid.NewGuid();
        var productId = Guid.NewGuid();
        var cart = CartEntity.Create(userId);
        cart.AddItem(productId, "Laptop", null, 1, 100m);
        var product = Product.Create("Laptop", "Desc", 100m, Guid.NewGuid(), "laptop");

        _cartRepo.Setup(r => r.GetByUserIdAsync(userId, default)).ReturnsAsync(cart);
        _productRepo.Setup(r => r.GetByIdAsync(productId, default)).ReturnsAsync(product);
        SetupActiveStore();
        SetupInventory(productId, 5);
        SetupDefaultAddress();
        _uow.Setup(u => u.SaveChangesAsync(default)).ReturnsAsync(1);

        await CreateHandler().Handle(ValidCommand(userId), default);

        cart.Items.Should().BeEmpty();
    }

    [Fact]
    public async Task Handle_ValidCoupon_AppliesDiscountAndSavesUsage()
    {
        var userId = Guid.NewGuid();
        var productId = Guid.NewGuid();
        var cart = CartEntity.Create(userId);
        cart.AddItem(productId, "Laptop", null, 2, 100m); // 200k
        var product = Product.Create("Laptop", "Desc", 100m, Guid.NewGuid(), "laptop");
        var coupon = Coupon.Create("SALE10", SmartShop.Domain.Enums.DiscountType.Percentage, 10, DateTime.UtcNow.AddDays(1), 5, "desc", 100);

        _cartRepo.Setup(r => r.GetByUserIdAsync(userId, default)).ReturnsAsync(cart);
        _productRepo.Setup(r => r.GetByIdAsync(productId, default)).ReturnsAsync(product);
        SetupActiveStore();
        SetupInventory(productId, 10);
        SetupDefaultAddress();
        _couponRepo.Setup(r => r.GetByCodeAsync("SALE10", default)).ReturnsAsync(coupon);
        _couponRepo.Setup(r => r.HasUsageByUserAsync(coupon.Id, userId, default)).ReturnsAsync(false);
        _uow.Setup(u => u.SaveChangesAsync(default)).ReturnsAsync(1);

        var result = await CreateHandler().Handle(ValidCommand(userId, "SALE10"), default);

        result.CouponCode.Should().Be("SALE10");
        result.DiscountAmount.Should().Be(20); // 10% of 200
        _couponUsageRepo.Verify(r => r.AddAsync(It.IsAny<CouponUsage>(), default), Times.Once);
        _couponRepo.Verify(r => r.Update(It.IsAny<Coupon>()), Times.Once);
    }

    [Fact]
    public async Task Handle_ProductCoupon_DiscountsOnlyOneUnit()
    {
        var userId = Guid.NewGuid();
        var productId = Guid.NewGuid();
        var cart = CartEntity.Create(userId);
        cart.AddItem(productId, "Laptop", null, 5, 100m); // 5 × 100k = 500k
        var product = Product.Create("Laptop", "Desc", 100m, Guid.NewGuid(), "laptop");
        var coupon = Coupon.Create(
            "FREE1", SmartShop.Domain.Enums.DiscountType.Percentage, 100,
            DateTime.UtcNow.AddDays(1), 5, "desc", 0, productId: productId);

        _cartRepo.Setup(r => r.GetByUserIdAsync(userId, default)).ReturnsAsync(cart);
        _productRepo.Setup(r => r.GetByIdAsync(productId, default)).ReturnsAsync(product);
        SetupActiveStore();
        SetupInventory(productId, 10);
        SetupDefaultAddress();
        _couponRepo.Setup(r => r.GetByCodeAsync("FREE1", default)).ReturnsAsync(coupon);
        _couponRepo.Setup(r => r.HasUsageByUserAsync(coupon.Id, userId, default)).ReturnsAsync(false);
        _uow.Setup(u => u.SaveChangesAsync(default)).ReturnsAsync(1);

        var result = await CreateHandler().Handle(ValidCommand(userId, "FREE1"), default);

        // Chỉ free 1 món (100k), không phải cả 5 món (500k).
        result.DiscountAmount.Should().Be(100m);
    }

    [Fact]
    public async Task Handle_ExpiredCoupon_ThrowsConflictException()
    {
        var userId = Guid.NewGuid();
        var productId = Guid.NewGuid();
        var cart = CartEntity.Create(userId);
        cart.AddItem(productId, "Laptop", null, 1, 100m);
        var product = Product.Create("Laptop", "Desc", 100m, Guid.NewGuid(), "laptop");
        var coupon = Coupon.Create("EXPIRED", SmartShop.Domain.Enums.DiscountType.FixedAmount, 50, DateTime.UtcNow.AddDays(-1), 5, "desc", 50);

        _cartRepo.Setup(r => r.GetByUserIdAsync(userId, default)).ReturnsAsync(cart);
        _productRepo.Setup(r => r.GetByIdAsync(productId, default)).ReturnsAsync(product);
        SetupActiveStore();
        SetupInventory(productId, 10);
        SetupDefaultAddress();
        _couponRepo.Setup(r => r.GetByCodeAsync("EXPIRED", default)).ReturnsAsync(coupon);

        var act = () => CreateHandler().Handle(ValidCommand(userId, "EXPIRED"), default);
        await act.Should().ThrowAsync<ConflictException>();
    }

    [Fact]
    public async Task Handle_CouponAlreadyUsedByUser_ThrowsConflictException()
    {
        var userId = Guid.NewGuid();
        var productId = Guid.NewGuid();
        var cart = CartEntity.Create(userId);
        cart.AddItem(productId, "Laptop", null, 1, 100m);
        var product = Product.Create("Laptop", "Desc", 100m, Guid.NewGuid(), "laptop");
        var coupon = Coupon.Create("ONCE", SmartShop.Domain.Enums.DiscountType.FixedAmount, 10, DateTime.UtcNow.AddDays(1), 5, "desc", 50);

        _cartRepo.Setup(r => r.GetByUserIdAsync(userId, default)).ReturnsAsync(cart);
        _productRepo.Setup(r => r.GetByIdAsync(productId, default)).ReturnsAsync(product);
        SetupActiveStore();
        SetupInventory(productId, 10);
        SetupDefaultAddress();
        _couponRepo.Setup(r => r.GetByCodeAsync("ONCE", default)).ReturnsAsync(coupon);
        _couponRepo.Setup(r => r.HasUsageByUserAsync(coupon.Id, userId, default)).ReturnsAsync(true);

        var act = () => CreateHandler().Handle(ValidCommand(userId, "ONCE"), default);
        await act.Should().ThrowAsync<ConflictException>();
    }

    [Fact]
    public async Task Handle_CouponBelowMinOrderValue_ThrowsConflictException()
    {
        var userId = Guid.NewGuid();
        var productId = Guid.NewGuid();
        var cart = CartEntity.Create(userId);
        cart.AddItem(productId, "Laptop", null, 1, 40m); // chỉ 40k
        var product = Product.Create("Laptop", "Desc", 40m, Guid.NewGuid(), "laptop");
        var coupon = Coupon.Create("MIN100", SmartShop.Domain.Enums.DiscountType.FixedAmount, 10, DateTime.UtcNow.AddDays(1), 5, "desc", 100);

        _cartRepo.Setup(r => r.GetByUserIdAsync(userId, default)).ReturnsAsync(cart);
        _productRepo.Setup(r => r.GetByIdAsync(productId, default)).ReturnsAsync(product);
        SetupActiveStore();
        SetupInventory(productId, 10);
        SetupDefaultAddress();
        _couponRepo.Setup(r => r.GetByCodeAsync("MIN100", default)).ReturnsAsync(coupon);
        _couponRepo.Setup(r => r.HasUsageByUserAsync(coupon.Id, userId, default)).ReturnsAsync(false);

        var act = () => CreateHandler().Handle(ValidCommand(userId, "MIN100"), default);
        await act.Should().ThrowAsync<ConflictException>();
    }

    [Fact]
    public async Task Handle_CouponNoRemainingUsage_ThrowsConflictException()
    {
        var userId = Guid.NewGuid();
        var productId = Guid.NewGuid();
        var cart = CartEntity.Create(userId);
        cart.AddItem(productId, "Laptop", null, 1, 100m);
        var product = Product.Create("Laptop", "Desc", 100m, Guid.NewGuid(), "laptop");
        var coupon = Coupon.Create("LIMITED", SmartShop.Domain.Enums.DiscountType.FixedAmount, 10, DateTime.UtcNow.AddDays(1), 1, "desc", 50);
        // Đã dùng hết lượt
        typeof(Coupon).GetProperty("UsedQuantity")!.SetValue(coupon, 1);

        _cartRepo.Setup(r => r.GetByUserIdAsync(userId, default)).ReturnsAsync(cart);
        _productRepo.Setup(r => r.GetByIdAsync(productId, default)).ReturnsAsync(product);
        SetupActiveStore();
        SetupInventory(productId, 10);
        SetupDefaultAddress();
        _couponRepo.Setup(r => r.GetByCodeAsync("LIMITED", default)).ReturnsAsync(coupon);
        _couponRepo.Setup(r => r.HasUsageByUserAsync(coupon.Id, userId, default)).ReturnsAsync(false);

        var act = () => CreateHandler().Handle(ValidCommand(userId, "LIMITED"), default);
        await act.Should().ThrowAsync<ConflictException>();
    }

    [Fact]
    public async Task Handle_WithStructuredShipping_SetsSnapshotFields()
    {
        var userId = Guid.NewGuid();
        var productId = Guid.NewGuid();
        var cart = CartEntity.Create(userId);
        cart.AddItem(productId, "Laptop", null, 1, 100m);
        var product = Product.Create("Laptop", "Desc", 100m, Guid.NewGuid(), "laptop");

        var address = UserAddress.Create(
            userId, "Home", "Test User", "0901234567",
            "123 Đường Lê Lợi", null, null);
        _userAddressRepo.Setup(r => r.GetByIdAsync(_addressId, default)).ReturnsAsync(address);

        _cartRepo.Setup(r => r.GetByUserIdAsync(userId, default)).ReturnsAsync(cart);
        _productRepo.Setup(r => r.GetByIdAsync(productId, default)).ReturnsAsync(product);
        SetupActiveStore();
        SetupInventory(productId, 10);
        _uow.Setup(u => u.SaveChangesAsync(default)).ReturnsAsync(1);

        var result = await CreateHandler().Handle(ValidCommand(userId), default);

        result.Should().NotBeNull();
        result.ShippingStreet.Should().Be("123 Đường Lê Lợi");
        result.ShippingWardName.Should().BeNull();
        result.ShippingProvinceName.Should().BeNull();
    }

    [Fact]
    public async Task Handle_ValidAddress_SnapshotsRecipientOntoOrder()
    {
        var userId = Guid.NewGuid();
        var productId = Guid.NewGuid();
        var cart = CartEntity.Create(userId);
        cart.AddItem(productId, "Laptop", null, 1, 100m);
        var product = Product.Create("Laptop", "Desc", 100m, Guid.NewGuid(), "laptop");

        var address = UserAddress.Create(
            userId, "Home", "Nguyễn Văn A", "0912345678",
            "123 Đường Lê Lợi", null, null);
        _userAddressRepo.Setup(r => r.GetByIdAsync(_addressId, default)).ReturnsAsync(address);

        Order? createdOrder = null;
        _orderRepo
            .Setup(r => r.AddAsync(It.IsAny<Order>(), default))
            .Callback<Order, CancellationToken>((order, _) => createdOrder = order)
            .Returns(Task.CompletedTask);

        _cartRepo.Setup(r => r.GetByUserIdAsync(userId, default)).ReturnsAsync(cart);
        _productRepo.Setup(r => r.GetByIdAsync(productId, default)).ReturnsAsync(product);
        SetupActiveStore();
        SetupInventory(productId, 10);
        _uow.Setup(u => u.SaveChangesAsync(default)).ReturnsAsync(1);

        await CreateHandler().Handle(ValidCommand(userId), default);

        // Snapshot phải lấy từ UserAddress lúc đặt hàng, không phải từ user/địa chỉ đọc lại sau đó.
        createdOrder.Should().NotBeNull();
        createdOrder!.RecipientName.Should().Be(address.RecipientName);
        createdOrder.RecipientPhone.Should().Be(address.Phone);
    }

    /// <summary>Bắt mọi OutboxMessage được add để assert theo EventType.</summary>
    private List<OutboxMessage> CaptureOutboxMessages()
    {
        var messages = new List<OutboxMessage>();
        _outboxRepo
            .Setup(r => r.AddAsync(It.IsAny<OutboxMessage>(), It.IsAny<CancellationToken>()))
            .Callback<OutboxMessage, CancellationToken>((m, _) => messages.Add(m))
            .Returns(Task.CompletedTask);
        return messages;
    }

    private void SetupValidOrder(Guid userId, Guid productId)
    {
        var cart = CartEntity.Create(userId);
        cart.AddItem(productId, "Laptop", null, 2, 100m);
        var product = Product.Create("Laptop", "Desc", 100m, Guid.NewGuid(), "laptop");

        _cartRepo.Setup(r => r.GetByUserIdAsync(userId, default)).ReturnsAsync(cart);
        _productRepo.Setup(r => r.GetByIdAsync(productId, default)).ReturnsAsync(product);
        SetupActiveStore();
        SetupInventory(productId, 10);
        SetupDefaultAddress();
        _uow.Setup(u => u.SaveChangesAsync(default)).ReturnsAsync(1);
    }

    [Fact]
    public async Task Handle_CodOrder_AddsReadyForDeliveryOutboxMessage()
    {
        var userId = Guid.NewGuid();
        var productId = Guid.NewGuid();
        SetupValidOrder(userId, productId);
        var outboxMessages = CaptureOutboxMessages();

        var result = await CreateHandler().Handle(
            new PlaceOrderCommand(userId, _storeId, _addressId, null, null, 0, PaymentMethod.COD), default);

        var readyMessage = outboxMessages
            .Should().ContainSingle(m => m.EventType == nameof(OrderReadyForDeliveryIntegrationEvent)).Which;

        // Cùng transaction và cùng AggregateKey với OrderPlaced để giữ thứ tự theo đơn.
        readyMessage.AggregateKey.Should().Be(result.Id.ToString());

        var payload = JsonSerializer.Deserialize<OrderReadyForDeliveryIntegrationEvent>(
            readyMessage.Payload, new JsonSerializerOptions(JsonSerializerDefaults.Web));

        payload.Should().NotBeNull();
        payload!.OrderId.Should().Be(result.Id);
        payload.CodAmount.Should().Be(result.TotalAmount);
        payload.TotalAmount.Should().Be(result.TotalAmount);
        payload.RecipientPhone.Should().Be("0901234567");
        payload.ItemCount.Should().Be(2);
    }

    [Fact]
    public async Task Handle_VnPayOrder_DoesNotAddReadyForDeliveryOutboxMessage()
    {
        var userId = Guid.NewGuid();
        var productId = Guid.NewGuid();
        SetupValidOrder(userId, productId);
        var outboxMessages = CaptureOutboxMessages();

        await CreateHandler().Handle(
            new PlaceOrderCommand(userId, _storeId, _addressId, null, null, 0, PaymentMethod.VNPay), default);

        // VNPay chỉ phát khi callback thanh toán thành công (C4), không phát lúc đặt đơn.
        outboxMessages.Should().NotContain(m => m.EventType == nameof(OrderReadyForDeliveryIntegrationEvent));
    }
}
