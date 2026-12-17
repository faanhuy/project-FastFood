using FluentAssertions;
using Microsoft.Extensions.Logging.Abstractions;
using Moq;
using SmartShop.Application.Common.Interfaces;
using SmartShop.Application.Features.AI;
using SmartShop.Application.Features.AI.Queries.SemanticSearch;
using SmartShop.Domain.Common.Exceptions;
using SmartShop.Domain.Entities;
using SmartShop.Domain.Enums;
using SmartShop.Domain.Interfaces;
using Xunit;

namespace SmartShop.Application.Tests.AI;

public class SemanticSearchQueryHandlerTests
{
    private readonly Mock<ISemanticKernelService> _semanticKernel = new();
    private readonly Mock<IProductRepository> _productRepo = new();
    private readonly Mock<IAppSettingRepository> _settings = new();
    private readonly Mock<IPriceCampaignRepository> _priceCampaignRepo = new();
    private readonly Mock<IFlashSaleRepository> _flashSaleRepo = new();
    private readonly Mock<IStoreInventoryRepository> _inventoryRepo = new();
    private readonly Mock<ICacheService> _cache = new();

    public SemanticSearchQueryHandlerTests()
    {
        _settings
            .Setup(s => s.GetDoubleAsync(It.IsAny<string>(), It.IsAny<double>(), It.IsAny<CancellationToken>()))
            .ReturnsAsync((string _, double defaultValue, CancellationToken _) => defaultValue);

        _flashSaleRepo
            .Setup(r => r.GetActiveFlashSalesAsync(It.IsAny<DateTime>(), It.IsAny<CancellationToken>()))
            .ReturnsAsync([]);

        _inventoryRepo
            .Setup(r => r.GetByStoreIdAsync(It.IsAny<Guid>(), It.IsAny<CancellationToken>()))
            .ReturnsAsync([]);

        _priceCampaignRepo
            .Setup(r => r.GetEffectivePriceItemsAsync(
                It.IsAny<Guid>(),
                It.IsAny<IEnumerable<(Guid productId, Guid? sizeId)>>(),
                It.IsAny<DateTime>(),
                It.IsAny<CancellationToken>()))
            .ReturnsAsync(new Dictionary<(Guid productId, Guid? sizeId), (int ruleType, decimal discountValue)>());

        _cache
            .Setup(c => c.GetAsync<List<SemanticSearchResultDto>>(It.IsAny<string>(), It.IsAny<CancellationToken>()))
            .ReturnsAsync((List<SemanticSearchResultDto>?)null);

        _cache
            .Setup(c => c.SetAsync(
                It.IsAny<string>(),
                It.IsAny<List<SemanticSearchResultDto>>(),
                It.IsAny<TimeSpan?>(),
                It.IsAny<CancellationToken>()))
            .Returns(Task.CompletedTask);
    }

    private SemanticSearchQueryHandler CreateHandler() => new(
        _semanticKernel.Object,
        _productRepo.Object,
        _settings.Object,
        _priceCampaignRepo.Object,
        _flashSaleRepo.Object,
        _inventoryRepo.Object,
        _cache.Object,
        NullLogger<SemanticSearchQueryHandler>.Instance);

    private static Product CreateProduct(string name, decimal price = 45_000m, string? description = null)
        => Product.Create(
            name,
            description ?? $"Mô tả {name}",
            price,
            Guid.NewGuid(),
            name.ToLowerInvariant().Replace(' ', '-'),
            "https://example.com/img.png");

    [Fact]
    public async Task Handle_StrongNameMatch_SkipsLlmAndReturnsProduct()
    {
        var product = CreateProduct("Gà Rán Giòn");
        _productRepo
            .Setup(r => r.GetActiveWithCategoryAsync(It.IsAny<CancellationToken>()))
            .ReturnsAsync([product]);

        var result = await CreateHandler().Handle(new SemanticSearchQuery("ga ran", 8), default);

        result.Should().ContainSingle();
        result[0].Id.Should().Be(product.Id);
        result[0].Score.Should().BeGreaterThanOrEqualTo(0.9);

        _semanticKernel.Verify(
            k => k.RerankSearchAsync(
                It.IsAny<string>(),
                It.IsAny<IReadOnlyList<SearchRankCandidate>>(),
                It.IsAny<int>(),
                It.IsAny<CancellationToken>()),
            Times.Never);
        _cache.Verify(
            c => c.SetAsync(
                It.IsAny<string>(),
                It.IsAny<List<SemanticSearchResultDto>>(),
                It.IsAny<TimeSpan?>(),
                It.IsAny<CancellationToken>()),
            Times.Once);
    }

    [Fact]
    public async Task Handle_PriceCampaign_AppliedBeforeLlmRerank()
    {
        var storeId = Guid.NewGuid();
        var product = CreateProduct("Coca Cola", 15_000m, "Nước ngọt có ga");
        var capturedCandidates = new List<SearchRankCandidate>();

        _productRepo
            .Setup(r => r.GetActiveWithCategoryAsync(It.IsAny<CancellationToken>()))
            .ReturnsAsync([product]);

        _priceCampaignRepo
            .Setup(r => r.GetEffectivePriceItemsAsync(
                storeId,
                It.IsAny<IEnumerable<(Guid productId, Guid? sizeId)>>(),
                It.IsAny<DateTime>(),
                It.IsAny<CancellationToken>()))
            .ReturnsAsync(new Dictionary<(Guid productId, Guid? sizeId), (int ruleType, decimal discountValue)>
            {
                [(product.Id, null)] = ((int)PriceRuleType.FixedPrice, 8_000m)
            });

        _semanticKernel
            .Setup(k => k.RerankSearchAsync(
                "nuoc ngot",
                It.IsAny<IReadOnlyList<SearchRankCandidate>>(),
                It.IsAny<int>(),
                It.IsAny<CancellationToken>()))
            .Callback((string _, IReadOnlyList<SearchRankCandidate> candidates, int _, CancellationToken _) =>
                capturedCandidates.AddRange(candidates))
            .ReturnsAsync([(product.Id, 0.8)]);

        var result = await CreateHandler().Handle(new SemanticSearchQuery("nuoc ngot", 8, storeId), default);

        capturedCandidates.Should().ContainSingle();
        capturedCandidates[0].EffectivePrice.Should().Be(8_000m);
        capturedCandidates[0].IsOnSale.Should().BeTrue();

        result.Should().ContainSingle();
        result[0].EffectivePrice.Should().Be(8_000m);
    }

    [Fact]
    public async Task Handle_AiFailure_FallsBackToLocalResults()
    {
        var product = CreateProduct("Gà Rán Giòn");
        _productRepo
            .Setup(r => r.GetActiveWithCategoryAsync(It.IsAny<CancellationToken>()))
            .ReturnsAsync([product]);

        _semanticKernel
            .Setup(k => k.RerankSearchAsync(
                It.IsAny<string>(),
                It.IsAny<IReadOnlyList<SearchRankCandidate>>(),
                It.IsAny<int>(),
                It.IsAny<CancellationToken>()))
            .ThrowsAsync(new ServiceUnavailableException("AI down"));

        var result = await CreateHandler().Handle(new SemanticSearchQuery("ga ran gion cay", 8), default);

        result.Should().ContainSingle();
        result[0].Id.Should().Be(product.Id);
    }

    [Fact]
    public async Task Handle_OutOfStockProduct_ExcludedWhenStoreHasInventory()
    {
        var storeId = Guid.NewGuid();
        var outOfStock = CreateProduct("Gà Rán A");
        var inStock = CreateProduct("Gà Rán B");

        _productRepo
            .Setup(r => r.GetActiveWithCategoryAsync(It.IsAny<CancellationToken>()))
            .ReturnsAsync([outOfStock, inStock]);

        _inventoryRepo
            .Setup(r => r.GetByStoreIdAsync(storeId, It.IsAny<CancellationToken>()))
            .ReturnsAsync([
                StoreInventory.Create(storeId, outOfStock.Id, 0),
                StoreInventory.Create(storeId, inStock.Id, 5)
            ]);

        var result = await CreateHandler().Handle(new SemanticSearchQuery("ga ran", 8, storeId), default);

        result.Should().ContainSingle();
        result[0].Id.Should().Be(inStock.Id);
    }

    [Fact]
    public async Task Handle_CacheHit_ReturnsCachedWithoutCallingRepository()
    {
        var cached = new List<SemanticSearchResultDto>
        {
            new(Guid.NewGuid(), "Cached", "Desc", 10_000m, 10_000m, null, "cached", null, Guid.NewGuid(), 0.8)
        };

        _cache
            .Setup(c => c.GetAsync<List<SemanticSearchResultDto>>(It.IsAny<string>(), It.IsAny<CancellationToken>()))
            .ReturnsAsync(cached);

        var result = await CreateHandler().Handle(new SemanticSearchQuery("ga ran", 8), default);

        result.Should().BeEquivalentTo(cached);
        _productRepo.Verify(r => r.GetActiveWithCategoryAsync(It.IsAny<CancellationToken>()), Times.Never);
        _semanticKernel.VerifyNoOtherCalls();
    }

    [Fact]
    public async Task Handle_CacheKey_NormalizesDiacriticsAndWhitespace()
    {
        var product = CreateProduct("Gà Rán Giòn");
        _productRepo
            .Setup(r => r.GetActiveWithCategoryAsync(It.IsAny<CancellationToken>()))
            .ReturnsAsync([product]);

        await CreateHandler().Handle(new SemanticSearchQuery("  Gà   Rán ", 8), default);

        _cache.Verify(
            c => c.GetAsync<List<SemanticSearchResultDto>>(
                "ai:search:v2:ga ran:top8:store",
                It.IsAny<CancellationToken>()),
            Times.Once);
    }

    // ── Normalizer ───────────────────────────────────────────────────────

    [Fact]
    public void Fold_RemovesVietnameseDiacritics_AndSpecialD()
    {
        AiSearchQueryNormalizer.Fold("Đồ  uống  Nước NGỌT").Should().Be("do uong nuoc ngot");
    }

    [Fact]
    public void Parse_ExtractsPriceRange_AndLowPriceIntent()
    {
        var intent = AiSearchQueryNormalizer.Parse("đồ uống rẻ dưới 50k");

        intent.MaxPrice.Should().Be(50_000m);
        intent.PrefersLowPrice.Should().BeTrue();
        intent.Terms.Should().Contain(["do", "uong", "nuoc"]);
    }

    [Fact]
    public void Parse_DetectsSaleIntent()
    {
        var intent = AiSearchQueryNormalizer.Parse("món giảm giá flash sale");

        intent.PrefersSale.Should().BeTrue();
    }

    [Fact]
    public void Score_UnrelatedProduct_ReturnsZero_EvenWhenPriceMatches()
    {
        var intent = AiSearchQueryNormalizer.Parse("gà rán rẻ dưới 50k");

        var score = AiSearchQueryNormalizer.Score(
            intent, "Trà Đào Cam Sả", "Đồ uống", "Trà trái cây", 30_000m, isOnSale: true);

        score.Should().Be(0);
    }
}
