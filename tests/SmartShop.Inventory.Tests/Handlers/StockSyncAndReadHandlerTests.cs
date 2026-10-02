using FluentAssertions;
using Moq;
using SmartShop.Inventory.Application.Common.Interfaces;
using SmartShop.Inventory.Application.Features.Stock.Commands.SetStockLevels;
using SmartShop.Inventory.Application.Features.Stock.Queries.GetProductLevelStock;
using SmartShop.Inventory.Application.Features.Stock.Queries.GetProductSizeStock;
using SmartShop.Inventory.Domain.Entities;
using SmartShop.Inventory.Domain.Interfaces;
using SmartShop.Inventory.Tests.TestData;
using Xunit;

namespace SmartShop.Inventory.Tests.Handlers;

public class StockSyncAndReadHandlerTests
{
    private readonly Mock<IInventoryItemRepository> _items = new();
    private readonly Mock<IProcessedIntegrationEventRepository> _processed = new();
    private readonly Mock<IUnitOfWork> _uow = new();

    [Fact]
    public async Task GetProductLevelStock_ProductWithSizes_ReturnsSumOfSizeSellable()
    {
        var productId = Guid.NewGuid();
        var sizeA = StockTestData.Item(available: 5, productId: productId, sizeId: Guid.NewGuid());
        var sizeB = StockTestData.Item(available: 7, productId: productId, sizeId: Guid.NewGuid());
        sizeB.Reserve(2);
        var productRow = StockTestData.Item(available: 100, productId: productId);
        _items
            .Setup(r => r.GetByStoreAndProductsAsync(StockTestData.StoreId, It.IsAny<IReadOnlyCollection<Guid>>(), It.IsAny<CancellationToken>()))
            .ReturnsAsync([sizeA, sizeB, productRow]);

        var result = await new GetProductLevelStockQueryHandler(_items.Object).Handle(
            new GetProductLevelStockQuery(StockTestData.StoreId, [productId]), CancellationToken.None);

        result[productId].Should().Be(10);   // 5 + (7 - 2); dòng không size không cộng thêm
    }

    [Fact]
    public async Task GetProductLevelStock_NoRows_ReturnsZeroInsteadOfThrowing()
    {
        var productId = Guid.NewGuid();
        _items
            .Setup(r => r.GetByStoreAndProductsAsync(It.IsAny<Guid>(), It.IsAny<IReadOnlyCollection<Guid>>(), It.IsAny<CancellationToken>()))
            .ReturnsAsync([]);

        var result = await new GetProductLevelStockQueryHandler(_items.Object).Handle(
            new GetProductLevelStockQuery(StockTestData.StoreId, [productId]), CancellationToken.None);

        result[productId].Should().Be(0);
    }

    [Fact]
    public async Task GetProductSizeStock_ReturnsOnlySizedRows()
    {
        var productId = Guid.NewGuid();
        var sizeId = Guid.NewGuid();
        _items
            .Setup(r => r.GetByStoreAndProductsAsync(StockTestData.StoreId, It.IsAny<IReadOnlyCollection<Guid>>(), It.IsAny<CancellationToken>()))
            .ReturnsAsync([
                StockTestData.Item(available: 4, productId: productId, sizeId: sizeId),
                StockTestData.Item(available: 9, productId: productId)]);

        var result = await new GetProductSizeStockQueryHandler(_items.Object).Handle(
            new GetProductSizeStockQuery(StockTestData.StoreId, productId), CancellationToken.None);

        result.Should().ContainSingle().Which.Should().Be(new ProductSizeStockLine(sizeId, 4));
    }

    [Fact]
    public async Task SetStockLevels_ExistingItem_KeepsReservedAndSetsSellable()
    {
        var item = StockTestData.Item(available: 10);
        item.Reserve(3);
        _items
            .Setup(r => r.GetByKeyAsync(item.StoreId, item.ProductId, null, It.IsAny<CancellationToken>()))
            .ReturnsAsync(item);
        var eventId = Guid.NewGuid();

        await Handler().Handle(
            new SetStockLevelsCommand(eventId, [new SetStockLevelLine(item.StoreId, item.ProductId, null, "sku", 20)]),
            CancellationToken.None);

        item.Sellable.Should().Be(20);
        item.QuantityReserved.Should().Be(3);
        _processed.Verify(p => p.AddAsync(It.Is<ProcessedIntegrationEvent>(e => e.Id == eventId), It.IsAny<CancellationToken>()), Times.Once);
        _uow.Verify(u => u.SaveChangesAsync(It.IsAny<CancellationToken>()), Times.Once);
    }

    [Fact]
    public async Task SetStockLevels_MissingItem_CreatesItemWithRequestedSellable()
    {
        var storeId = StockTestData.StoreId;
        var productId = Guid.NewGuid();
        _items
            .Setup(r => r.GetByKeyAsync(storeId, productId, null, It.IsAny<CancellationToken>()))
            .ReturnsAsync((InventoryItem?)null);
        InventoryItem? added = null;
        _items
            .Setup(r => r.AddAsync(It.IsAny<InventoryItem>(), It.IsAny<CancellationToken>()))
            .Callback<InventoryItem, CancellationToken>((i, _) => added = i)
            .Returns(Task.CompletedTask);

        await Handler().Handle(
            new SetStockLevelsCommand(Guid.NewGuid(), [new SetStockLevelLine(storeId, productId, null, "slug", 8)]),
            CancellationToken.None);

        added.Should().NotBeNull();
        added!.Sku.Should().Be("slug");
        added.Sellable.Should().Be(8);
    }

    [Fact]
    public async Task SetStockLevels_AlreadyProcessedEvent_IsNoOp()
    {
        _processed
            .Setup(p => p.ExistsAsync(It.IsAny<Guid>(), It.IsAny<CancellationToken>()))
            .ReturnsAsync(true);

        await Handler().Handle(
            new SetStockLevelsCommand(Guid.NewGuid(),
                [new SetStockLevelLine(StockTestData.StoreId, Guid.NewGuid(), null, "sku", 5)]),
            CancellationToken.None);

        _items.Verify(r => r.GetByKeyAsync(It.IsAny<Guid>(), It.IsAny<Guid>(), It.IsAny<Guid?>(), It.IsAny<CancellationToken>()), Times.Never);
        _uow.Verify(u => u.SaveChangesAsync(It.IsAny<CancellationToken>()), Times.Never);
    }

    [Fact]
    public void SetStockLevel_NegativeValue_Throws()
    {
        var item = StockTestData.Item();

        var act = () => item.SetStockLevel(-1);

        act.Should().Throw<ArgumentOutOfRangeException>();
    }

    private SetStockLevelsCommandHandler Handler() => new(_items.Object, _processed.Object, _uow.Object);
}
