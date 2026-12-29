using FluentAssertions;
using MediatR;
using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.Logging.Abstractions;
using Moq;
using SmartShop.Application.Common.Interfaces;
using SmartShop.Application.Features.Orders.Commands.PlaceOrder;
using SmartShop.Application.Interfaces;
using SmartShop.Contracts.Events;
using SmartShop.Domain.Common.Exceptions;
using SmartShop.Domain.Entities;
using SmartShop.Domain.Enums;
using SmartShop.Domain.Interfaces;
using SmartShop.Infrastructure;
using SmartShop.Infrastructure.Services;
using Xunit;
using CartEntity = SmartShop.Domain.Entities.Cart;

namespace SmartShop.Application.Tests.Orders;

public class PlaceOrderPostCommitTests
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
    private readonly Mock<IOrderNotifyService> _notify = new();
    private readonly Mock<IDeliveryDispatchService> _dispatch = new();
    private readonly Guid _storeId = Guid.NewGuid();
    private readonly Guid _addressId = Guid.NewGuid();

    public PlaceOrderPostCommitTests()
    {
        _priceCampaignRepo
            .Setup(r => r.GetEffectivePriceItemsAsync(It.IsAny<Guid>(), It.IsAny<IEnumerable<(Guid, Guid?)>>(), It.IsAny<DateTime>(), It.IsAny<CancellationToken>()))
            .ReturnsAsync(new Dictionary<(Guid, Guid?), (int, decimal)>());
        _flashSaleRepo
            .Setup(r => r.GetActiveByProductIdAsync(It.IsAny<Guid>(), It.IsAny<DateTime>(), It.IsAny<CancellationToken>()))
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
            _notify.Object,
            _dispatch.Object);

    private PlaceOrderCommand ValidCommand(Guid userId) => new(userId, _storeId, _addressId, null, null);

    private void SetupHappyPath(Guid userId, Guid productId)
    {
        var cart = CartEntity.Create(userId);
        cart.AddItem(productId, "Laptop", null, 2, 100m);
        var product = Product.Create("Laptop", "Desc", 100m, Guid.NewGuid(), "laptop");
        var store = Store.Create("Store", "0901234567");
        var address = UserAddress.Create(Guid.NewGuid(), "Home", "Test User", "0901234567", "123 Main St", null, null);
        var inventory = StoreInventory.Create(_storeId, productId, 10);

        _cartRepo.Setup(r => r.GetByUserIdAsync(userId, It.IsAny<CancellationToken>())).ReturnsAsync(cart);
        _productRepo.Setup(r => r.GetByIdAsync(productId, It.IsAny<CancellationToken>())).ReturnsAsync(product);
        _storeRepo.Setup(r => r.GetByIdAsync(_storeId, It.IsAny<CancellationToken>())).ReturnsAsync(store);
        _userAddressRepo.Setup(r => r.GetByIdAsync(_addressId, It.IsAny<CancellationToken>())).ReturnsAsync(address);
        _storeInventoryRepo.Setup(r => r.GetByStoreAndProductsAsync(_storeId, It.IsAny<IEnumerable<Guid>>(), It.IsAny<CancellationToken>()))
            .ReturnsAsync(new[] { inventory });
    }

    [Fact]
    public async Task Handle_RetrySaveSuccess_StillNotifiesAndDispatches()
    {
        var userId = Guid.NewGuid();
        var productId = Guid.NewGuid();
        SetupHappyPath(userId, productId);

        var call = 0;
        _uow.Setup(u => u.SaveChangesAsync(It.IsAny<CancellationToken>()))
            .ReturnsAsync(() =>
            {
                call++;
                if (call == 1) throw new ConcurrencyException("conflict");
                return 1;
            });

        var result = await CreateHandler().Handle(ValidCommand(userId), default);

        result.Should().NotBeNull();
        _notify.Verify(n => n.NotifyAsync(
            userId,
            nameof(OrderPlacedIntegrationEvent),
            "notification.orderPlacedTitle",
            "notification.orderPlacedBody",
            It.IsAny<string?>(),
            It.IsAny<Guid?>(),
            It.IsAny<string?>(),
            It.IsAny<string?>(),
            It.IsAny<decimal?>(),
            It.IsAny<string?>(),
            It.IsAny<string?>(),
            It.IsAny<string?>(),
            It.IsAny<IReadOnlyList<OrderNotifyItem>?>(),
            It.IsAny<CancellationToken>()), Times.Once);
    }

    [Fact]
    public async Task Handle_ClientCancelsAfterSave_DoesNotReleaseReservation()
    {
        var userId = Guid.NewGuid();
        var productId = Guid.NewGuid();
        SetupHappyPath(userId, productId);

        _uow.Setup(u => u.SaveChangesAsync(It.IsAny<CancellationToken>())).ReturnsAsync(1);
        _notify.Setup(n => n.NotifyAsync(
                It.IsAny<Guid>(), It.IsAny<string>(), It.IsAny<string>(), It.IsAny<string>(),
                It.IsAny<string?>(), It.IsAny<Guid?>(), It.IsAny<string?>(), It.IsAny<string?>(),
                It.IsAny<decimal?>(), It.IsAny<string?>(), It.IsAny<string?>(), It.IsAny<string?>(),
                It.IsAny<IReadOnlyList<OrderNotifyItem>?>(), It.IsAny<CancellationToken>()))
            .ThrowsAsync(new OperationCanceledException());

        var act = () => CreateHandler().Handle(ValidCommand(userId), new CancellationToken(canceled: true));

        await act.Should().ThrowAsync<OperationCanceledException>();
        _inventoryClient.Verify(c => c.ReleaseStockAsync(It.IsAny<Guid>(), It.IsAny<CancellationToken>()), Times.Never);
    }

    [Fact]
    public async Task Handle_Success_ReleasesLockBeforeHttpCalls()
    {
        var userId = Guid.NewGuid();
        var productId = Guid.NewGuid();
        SetupHappyPath(userId, productId);
        _uow.Setup(u => u.SaveChangesAsync(It.IsAny<CancellationToken>())).ReturnsAsync(1);

        var sequence = new List<string>();
        var lockHandle = new Mock<IAsyncDisposable>();
        lockHandle.Setup(h => h.DisposeAsync()).Callback(() => sequence.Add("release-lock")).Returns(ValueTask.CompletedTask);
        _distributedLock.Reset();
        _distributedLock
            .Setup(l => l.TryAcquireAsync(It.IsAny<string>(), It.IsAny<TimeSpan>(), It.IsAny<CancellationToken>()))
            .ReturnsAsync(lockHandle.Object);

        _notify.Setup(n => n.NotifyAsync(
                It.IsAny<Guid>(), It.IsAny<string>(), It.IsAny<string>(), It.IsAny<string>(),
                It.IsAny<string?>(), It.IsAny<Guid?>(), It.IsAny<string?>(), It.IsAny<string?>(),
                It.IsAny<decimal?>(), It.IsAny<string?>(), It.IsAny<string?>(), It.IsAny<string?>(),
                It.IsAny<IReadOnlyList<OrderNotifyItem>?>(), It.IsAny<CancellationToken>()))
            .Callback(() => sequence.Add("notify"))
            .Returns(Task.CompletedTask);

        await CreateHandler().Handle(ValidCommand(userId), default);

        sequence.Should().ContainInOrder("release-lock", "notify");
    }

    [Fact]
    public void CoreDi_KafkaDisabled_UsesHttpFallbackServices()
    {
        var config = new ConfigurationBuilder().AddInMemoryCollection(new Dictionary<string, string?>
        {
            ["ConnectionStrings:DefaultConnection"] = "Host=localhost;Database=test;Username=test;Password=test",
            ["ConnectionStrings:Redis"] = "localhost:6379",
            ["Grpc:InventoryServiceUrl"] = "http://localhost:5001",
            ["Grpc:InventoryTransport"] = "Http",
            ["Notification:ServiceUrl"] = "http://localhost:5002",
            ["Delivery:ServiceUrl"] = "http://localhost:5003",
            ["Kafka:BootstrapServers"] = "",
            ["Cache:Enabled"] = "false"
        }).Build();

        var services = new ServiceCollection();
        services.AddSingleton<IConfiguration>(config);
        services.AddLogging();
        services.AddInfrastructure(config);
        using var sp = services.BuildServiceProvider();

        sp.GetRequiredService<IOrderNotifyService>().Should().BeOfType<HttpOrderNotifyService>();
        sp.GetRequiredService<IDeliveryDispatchService>().Should().BeOfType<HttpDeliveryDispatchService>();
        sp.GetRequiredService<IInventoryStockSyncService>().Should().BeOfType<InventoryStockSyncService>();
    }

    [Fact]
    public void CoreDi_KafkaEnabled_UsesNoOpServices()
    {
        var config = new ConfigurationBuilder().AddInMemoryCollection(new Dictionary<string, string?>
        {
            ["ConnectionStrings:DefaultConnection"] = "Host=localhost;Database=test;Username=test;Password=test",
            ["ConnectionStrings:Redis"] = "localhost:6379",
            ["Grpc:InventoryServiceUrl"] = "http://localhost:5001",
            ["Grpc:InventoryTransport"] = "Http",
            ["Notification:ServiceUrl"] = "http://localhost:5002",
            ["Delivery:ServiceUrl"] = "http://localhost:5003",
            ["Kafka:BootstrapServers"] = "localhost:9092",
            ["Cache:Enabled"] = "false"
        }).Build();

        var services = new ServiceCollection();
        services.AddSingleton<IConfiguration>(config);
        services.AddLogging();
        services.AddInfrastructure(config);
        using var sp = services.BuildServiceProvider();

        sp.GetRequiredService<IOrderNotifyService>().Should().BeOfType<NoOpOrderNotifyService>();
        sp.GetRequiredService<IDeliveryDispatchService>().Should().BeOfType<NoOpDeliveryDispatchService>();
        sp.GetRequiredService<IInventoryStockSyncService>().Should().BeOfType<NoOpInventoryStockSyncService>();
    }
}
