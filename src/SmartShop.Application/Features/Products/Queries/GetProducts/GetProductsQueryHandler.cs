using MediatR;
using SmartShop.Application.Common.Interfaces;
using SmartShop.Application.DTOs;
using SmartShop.Domain.Enums;
using SmartShop.Domain.Interfaces;

namespace SmartShop.Application.Products.Queries.GetProducts;

public class GetProductsQueryHandler(
    IProductRepository repository,
    IPriceCampaignRepository priceCampaignRepository,
    ICacheService cache
) : IRequestHandler<GetProductsQuery, PagedResult<ProductDto>>
{
    public async Task<PagedResult<ProductDto>> Handle(GetProductsQuery request, CancellationToken cancellationToken)
    {
        var sortByKey = request.SortBy.ToString().ToLower();
        // Cache key phải chứa mọi filter, nếu không kết quả có/không lọc active hoặc lọc giá sẽ lẫn nhau.
        var cacheKey = $"products:list:v2:p{request.Page}:ps{request.PageSize}:cat{request.CategoryId}:q{request.Search}:s{sortByKey}:store{request.StoreId ?? Guid.Empty}:active{request.IsActiveFilter}:pmin{request.PriceMin}:pmax{request.PriceMax}";

        var cached = await cache.GetAsync<PagedResult<ProductDto>>(cacheKey, cancellationToken);
        if (cached is not null) return cached;

        // Overload có filter active/giá chỉ cần khi có ít nhất một filter đó.
        var hasExtraFilters =
            request.IsActiveFilter.HasValue || request.PriceMin.HasValue || request.PriceMax.HasValue;

        var sortByStr = request.SortBy switch
        {
            ProductSortBy.PriceAsc    => "price_asc",
            ProductSortBy.PriceDesc   => "price_desc",
            ProductSortBy.NameAsc     => "name_asc",
            ProductSortBy.NameDesc    => "name_desc",
            ProductSortBy.BestSelling => "best_selling",
            _                         => "newest",
        };

        var (items, totalCount) = hasExtraFilters
            ? await repository.GetPagedAsync(
                request.Page, request.PageSize, request.CategoryId, request.Search,
                sortByStr, request.IsActiveFilter, request.PriceMin, request.PriceMax, cancellationToken)
            : await repository.GetPagedAsync(
                request.Page, request.PageSize, request.CategoryId, request.Search, sortByStr, cancellationToken);

        List<ProductDto> dtos;

        // Load effective prices if storeId provided
        if (request.StoreId.HasValue)
        {
            var at = DateTime.UtcNow;
            var keys = new List<(Guid productId, Guid? sizeId)>();
            foreach (var p in items)
            {
                keys.Add((p.Id, null));
                keys.AddRange(p.Sizes
                    .Where(s => s.IsActive)
                    .Select(s => (p.Id, (Guid?)s.Id)));
            }

            var rules = await priceCampaignRepository.GetEffectivePriceItemsAsync(
                request.StoreId.Value, keys, at, cancellationToken);

            dtos = items.Select(p =>
            {
                var effectivePrice = rules.TryGetValue((p.Id, null), out var rule)
                    ? ComputePrice(p.Price, rule)
                    : p.Price;

                var sizes = p.Sizes
                    .Where(s => s.IsActive)
                    .OrderBy(s => s.DisplayOrder)
                    .Select(s =>
                    {
                        decimal? sizeEffective = null;
                        if (rules.TryGetValue((p.Id, s.Id), out var sizeRule))
                            sizeEffective = ComputePrice(p.Price, sizeRule);
                        else if (rules.TryGetValue((p.Id, null), out var productRule))
                            sizeEffective = ComputePrice(p.Price, productRule);

                        return new SizeDto(s.Id, s.SizeLabel, s.DisplayOrder, s.IsActive, sizeEffective);
                    })
                    .ToList()
                    .AsReadOnly();

                return new ProductDto(
                    p.Id, p.Name, p.Description, p.Price, p.OriginalPrice,
                    p.Slug, p.ImageUrl, p.IsActive, p.CategoryId, p.CreatedAt,
                    p.HasSizes, p.SizeType?.ToString(), effectivePrice, sizes);
            }).ToList();
        }
        else
        {
            dtos = items.Select(p =>
            {
                var sizes = p.Sizes
                    .Where(s => s.IsActive)
                    .OrderBy(s => s.DisplayOrder)
                    .Select(s => new SizeDto(s.Id, s.SizeLabel, s.DisplayOrder, s.IsActive))
                    .ToList()
                    .AsReadOnly();

                return new ProductDto(
                    p.Id, p.Name, p.Description, p.Price, p.OriginalPrice,
                    p.Slug, p.ImageUrl, p.IsActive, p.CategoryId, p.CreatedAt,
                    p.HasSizes, p.SizeType?.ToString(), Sizes: sizes);
            }).ToList();
        }

        var result = new PagedResult<ProductDto>(dtos, totalCount, request.Page, request.PageSize);

        await cache.SetAsync(cacheKey, result, TimeSpan.FromMinutes(5), cancellationToken);

        return result;
    }

    private static decimal ComputePrice(decimal basePrice, (int ruleType, decimal discountValue) rule) =>
        (PriceRuleType)rule.ruleType switch
        {
            PriceRuleType.Coefficient => basePrice * rule.discountValue,
            PriceRuleType.FixedPrice => rule.discountValue,
            _ => basePrice
        };
}
