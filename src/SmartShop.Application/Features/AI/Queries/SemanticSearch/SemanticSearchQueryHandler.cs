using MediatR;
using Microsoft.Extensions.Logging;
using SmartShop.Application.Common.Interfaces;
using SmartShop.Domain.Entities;
using SmartShop.Domain.Enums;
using SmartShop.Domain.Interfaces;

namespace SmartShop.Application.Features.AI.Queries.SemanticSearch;

public class SemanticSearchQueryHandler(
    ISemanticKernelService semanticKernel,
    IProductRepository productRepository,
    IAppSettingRepository settings,
    IPriceCampaignRepository priceCampaignRepository,
    IFlashSaleRepository flashSaleRepository,
    IStoreInventoryRepository storeInventoryRepository,
    ICacheService cache,
    ILogger<SemanticSearchQueryHandler> logger
) : IRequestHandler<SemanticSearchQuery, IReadOnlyList<SemanticSearchResultDto>>
{
    private sealed class Candidate(
        Product product, string categoryName, decimal effectivePrice, bool isOnSale, double localScore)
    {
        public Product Product { get; } = product;
        public string CategoryName { get; } = categoryName;
        public decimal EffectivePrice { get; set; } = effectivePrice;
        public bool IsOnSale { get; set; } = isOnSale;
        public double LocalScore { get; set; } = localScore;
        public double Score { get; set; } = localScore;
    }

    public async Task<IReadOnlyList<SemanticSearchResultDto>> Handle(
        SemanticSearchQuery request, CancellationToken cancellationToken)
    {
        var normalizedQuery = AiSearchQueryNormalizer.NormalizeForCache(request.Query);
        var cacheKey = $"ai:search:v2:{normalizedQuery}:top{request.TopN}:store{request.StoreId}";

        var cached = await cache.GetAsync<List<SemanticSearchResultDto>>(cacheKey, cancellationToken);
        if (cached is not null) return cached;

        var minScore = await settings.GetDoubleAsync("AI:Search:MinScore", defaultValue: 0.3, cancellationToken);
        var maxCandidates = (int)Math.Clamp(
            await settings.GetDoubleAsync("AI:Search:MaxCandidates", defaultValue: 30, cancellationToken), 5, 60);
        var strongMatchScore = await settings.GetDoubleAsync(
            "AI:Search:StrongMatchScore", defaultValue: 0.88, cancellationToken);
        var cacheMinutes = Math.Max(1, await settings.GetDoubleAsync(
            "AI:Search:CacheMinutes", defaultValue: 20, cancellationToken));

        var intent = AiSearchQueryNormalizer.Parse(request.Query);
        var now = DateTime.UtcNow;

        var activeProducts = (await productRepository.GetActiveWithCategoryAsync(cancellationToken))
            .Where(p => p.IsActive)
            .ToList();

        if (activeProducts.Count == 0)
            return await CacheEmptyAsync(cacheKey, cacheMinutes, cancellationToken);

        // Lọc hết hàng theo chi nhánh khách chọn (nếu store có dữ liệu tồn kho).
        if (request.StoreId is Guid storeId)
        {
            var inventories = (await storeInventoryRepository.GetByStoreIdAsync(storeId, cancellationToken)).ToList();
            if (inventories.Count > 0)
            {
                var stockByProduct = inventories
                    .GroupBy(i => i.ProductId)
                    .ToDictionary(g => g.Key, g => g.Sum(i => i.Quantity));

                activeProducts = activeProducts
                    .Where(p => stockByProduct.TryGetValue(p.Id, out var qty) && qty > 0)
                    .ToList();

                if (activeProducts.Count == 0)
                    return await CacheEmptyAsync(cacheKey, cacheMinutes, cancellationToken);
            }
        }

        // Flash sale đang chạy — giá sale thấp nhất còn hàng của từng sản phẩm.
        var flashPrices = await GetActiveFlashPricesAsync(now, cancellationToken);

        var allCandidates = activeProducts.Select(p =>
        {
            var categoryName = p.Category?.Name ?? string.Empty;
            var isOnSale = flashPrices.TryGetValue(p.Id, out var flashPrice) && flashPrice < p.Price;
            var effectivePrice = isOnSale ? flashPrice : p.Price;
            var localScore = AiSearchQueryNormalizer.Score(
                intent, p.Name, categoryName, p.Description, effectivePrice, isOnSale);
            return new Candidate(p, categoryName, effectivePrice, isOnSale, localScore);
        }).ToList();

        var hadRelevantMatches = allCandidates.Any(c => c.LocalScore > 0);

        // Lọc local trước để giảm số ứng viên gửi LLM.
        var pool = allCandidates
            .Where(c => c.LocalScore > 0)
            .OrderByDescending(c => c.LocalScore)
            .ThenBy(c => c.EffectivePrice)
            .Take(maxCandidates * 2)
            .ToList();

        if (pool.Count == 0)
        {
            // Không khớp từ khóa (vd sai chính tả nặng): vẫn cho LLM cơ hội với ít ứng viên mới nhất.
            pool = allCandidates
                .OrderByDescending(c => c.Product.CreatedAt)
                .Take(maxCandidates)
                .ToList();
        }

        // Áp dụng price campaign theo store trước khi rerank.
        if (request.StoreId is Guid campaignStoreId && pool.Count > 0)
        {
            var keys = pool.Select(c => (c.Product.Id, (Guid?)null)).ToList();
            var priceRules = await priceCampaignRepository.GetEffectivePriceItemsAsync(
                campaignStoreId, keys, now, cancellationToken);

            foreach (var candidate in pool)
            {
                if (priceRules.TryGetValue((candidate.Product.Id, null), out var rule))
                {
                    var computed = (PriceRuleType)rule.Item1 switch
                    {
                        PriceRuleType.Coefficient => candidate.Product.Price * rule.Item2,
                        PriceRuleType.FixedPrice => rule.Item2,
                        _ => candidate.Product.Price
                    };

                    if (computed > 0 && computed < candidate.EffectivePrice)
                    {
                        candidate.EffectivePrice = computed;
                        candidate.IsOnSale = true;
                    }
                }

                candidate.LocalScore = AiSearchQueryNormalizer.Score(
                    intent, candidate.Product.Name, candidate.CategoryName,
                    candidate.Product.Description, candidate.EffectivePrice, candidate.IsOnSale);
            }

            pool = (hadRelevantMatches ? pool.Where(c => c.LocalScore > 0) : pool)
                .OrderByDescending(c => c.LocalScore)
                .ThenBy(c => c.EffectivePrice)
                .Take(maxCandidates)
                .ToList();
        }
        else
        {
            pool = pool.Take(maxCandidates).ToList();
        }

        if (pool.Count == 0)
            return await CacheEmptyAsync(cacheKey, cacheMinutes, cancellationToken);

        // Khớp tên rất mạnh → trả luôn, không tốn token gọi LLM.
        if (pool[0].LocalScore >= strongMatchScore)
        {
            var localResults = OrderByIntent(pool.Where(c => c.LocalScore >= minScore), intent)
                .Take(request.TopN)
                .Select(ToDto)
                .ToList();

            if (localResults.Count > 0)
            {
                await cache.SetAsync(cacheKey, localResults, TimeSpan.FromMinutes(cacheMinutes), cancellationToken);
                return localResults;
            }
        }

        var llmCandidates = pool
            .Select(c => new SearchRankCandidate(
                c.Product.Id,
                c.Product.Name,
                c.CategoryName,
                c.EffectivePrice,
                c.Product.Price,
                c.IsOnSale))
            .ToList();

        IReadOnlyList<(Guid Id, double Score)> ranked = [];
        var aiSucceeded = false;

        try
        {
            ranked = await semanticKernel.RerankSearchAsync(
                request.Query, llmCandidates, request.TopN, cancellationToken);
            aiSucceeded = true;
        }
        catch (Exception ex) when (ex is not OperationCanceledException)
        {
            logger.LogWarning(ex,
                "AI rerank failed for query {Query}; falling back to local results.", normalizedQuery);
        }

        if (!aiSucceeded)
        {
            var fallback = OrderByIntent(pool.Where(c => c.LocalScore >= minScore), intent)
                .Take(request.TopN)
                .Select(ToDto)
                .ToList();

            await cache.SetAsync(cacheKey, fallback,
                TimeSpan.FromMinutes(Math.Min(5, cacheMinutes)), cancellationToken);
            return fallback;
        }

        var poolById = pool.ToDictionary(c => c.Product.Id);
        var matched = new Dictionary<Guid, Candidate>();

        foreach (var (id, score) in ranked)
        {
            if (!poolById.TryGetValue(id, out var candidate)) continue;

            var aiScore = Math.Clamp(score, 0, 1);
            var hybridScore = aiScore * 0.75 + candidate.LocalScore * 0.25;
            if (hybridScore < minScore) continue;

            if (!matched.TryGetValue(id, out var existing) || hybridScore > existing.Score)
            {
                candidate.Score = hybridScore;
                matched[id] = candidate;
            }
        }

        var results = OrderByIntent(matched.Values, intent)
            .Take(request.TopN)
            .Select(ToDto)
            .ToList();

        await cache.SetAsync(cacheKey, results, TimeSpan.FromMinutes(cacheMinutes), cancellationToken);
        return results;
    }

    private async Task<Dictionary<Guid, decimal>> GetActiveFlashPricesAsync(
        DateTime now, CancellationToken ct)
    {
        var result = new Dictionary<Guid, decimal>();
        var flashSales = await flashSaleRepository.GetActiveFlashSalesAsync(now, ct);

        foreach (var flashSale in flashSales)
        {
            if (!flashSale.IsCurrentlyActive(now)) continue;

            foreach (var item in flashSale.Items)
            {
                if (!item.HasStock()) continue;

                if (!result.TryGetValue(item.ProductId, out var current) || item.SalePrice < current)
                    result[item.ProductId] = item.SalePrice;
            }
        }

        return result;
    }

    private static IEnumerable<Candidate> OrderByIntent(IEnumerable<Candidate> items, SearchQueryIntent intent)
    {
        var list = items.ToList();

        if (intent.MinPrice.HasValue || intent.MaxPrice.HasValue)
        {
            var inRange = list.Where(c =>
                (!intent.MinPrice.HasValue || c.EffectivePrice >= intent.MinPrice.Value) &&
                (!intent.MaxPrice.HasValue || c.EffectivePrice <= intent.MaxPrice.Value)).ToList();

            if (inRange.Count > 0)
                list = inRange;
        }

        if (intent.PrefersLowPrice || (intent.MaxPrice.HasValue && !intent.MinPrice.HasValue))
        {
            return list
                .OrderBy(c => c.EffectivePrice)
                .ThenByDescending(c => c.Score);
        }

        return list
            .OrderByDescending(c => c.Score)
            .ThenBy(c => c.EffectivePrice);
    }

    private async Task<IReadOnlyList<SemanticSearchResultDto>> CacheEmptyAsync(
        string cacheKey, double cacheMinutes, CancellationToken ct)
    {
        IReadOnlyList<SemanticSearchResultDto> empty = [];
        var list = new List<SemanticSearchResultDto>();
        await cache.SetAsync(cacheKey, list, TimeSpan.FromMinutes(Math.Min(5, cacheMinutes)), ct);
        return empty;
    }

    private static SemanticSearchResultDto ToDto(Candidate candidate)
    {
        var p = candidate.Product;
        var effectivePrice = candidate.IsOnSale && candidate.EffectivePrice < p.Price
            ? candidate.EffectivePrice
            : (decimal?)null;

        return new SemanticSearchResultDto(
            p.Id, p.Name, p.Description,
            p.Price, p.OriginalPrice, effectivePrice,
            p.Slug, p.ImageUrl, p.CategoryId,
            Math.Round(candidate.Score, 4));
    }
}
