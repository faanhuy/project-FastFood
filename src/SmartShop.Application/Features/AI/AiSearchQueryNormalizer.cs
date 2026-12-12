using System.Globalization;
using System.Text;
using System.Text.RegularExpressions;

namespace SmartShop.Application.Features.AI;

public sealed record SearchQueryIntent(
    string Original,
    string Normalized,
    IReadOnlyList<string> Terms,
    decimal? MinPrice,
    decimal? MaxPrice,
    bool PrefersLowPrice,
    bool PrefersSale)
{
    public IReadOnlyList<string> BaseTokens =>
        Normalized.Split(' ', StringSplitOptions.RemoveEmptyEntries);
}

/// <summary>
/// Chuẩn hóa truy vấn tiếng Việt cho tìm kiếm sản phẩm: bỏ dấu, đồng nghĩa,
/// nhận diện ý định giá / sale để lọc và chấm điểm local trước khi gọi LLM.
/// </summary>
public static class AiSearchQueryNormalizer
{
    private static readonly Dictionary<string, string[]> Synonyms = new(StringComparer.Ordinal)
    {
        ["kfc"] = ["ga ran"],
        ["fried chicken"] = ["ga ran"],
        ["hamburger"] = ["burger"],
        ["bo go"] = ["burger"],
        ["banh pizza"] = ["pizza"],
        ["do uong"] = ["do uong", "nuoc"],
        ["thuc uong"] = ["do uong", "nuoc"],
        ["nuoc uong"] = ["do uong", "nuoc"],
        ["drink"] = ["do uong", "nuoc"],
        ["drinks"] = ["do uong", "nuoc"],
        ["beverage"] = ["do uong", "nuoc"],
        ["nuoc ngot"] = ["nuoc ngot", "nuoc"],
        ["coca"] = ["nuoc ngot", "coca"],
        ["coca cola"] = ["nuoc ngot", "coca"],
        ["pepsi"] = ["nuoc ngot", "pepsi"],
        ["sting"] = ["nuoc ngot", "sting"],
        ["soda"] = ["nuoc ngot"],
        ["ca phe"] = ["ca phe", "coffee"],
        ["coffee"] = ["ca phe", "coffee"],
        ["tra sua"] = ["tra sua"],
        ["milk tea"] = ["tra sua"],
        ["do an vat"] = ["do an vat", "snack"],
        ["snack"] = ["do an vat", "snack"],
        ["snacks"] = ["do an vat", "snack"],
        ["com bo"] = ["combo"],
        ["banh mi"] = ["banh mi"],
        ["bread"] = ["banh mi"],
        ["salad"] = ["salad", "rau"],
        ["rau tron"] = ["salad", "rau"],
        ["meat"] = ["thit"],
        ["seafood"] = ["hai san"],
        ["hai san"] = ["hai san"],
        ["fried rice"] = ["com chien"],
        ["com rang"] = ["com chien"],
        ["spaghetti"] = ["mi y", "pasta"],
        ["pasta"] = ["mi y", "pasta"],
        ["mi y"] = ["mi y", "pasta"],
        ["milk"] = ["sua", "milk"],
        ["fruit"] = ["trai cay", "fruit"],
        ["trai cay"] = ["trai cay", "fruit"],
        ["cake"] = ["banh", "cake"],
        ["cheap"] = ["gia re"],
        ["low price"] = ["gia re"]
    };

    private static readonly string[] LowPricePhrases =
        ["gia re", "re nhat", "re", "tiet kiem", "gia tot", "binh dan", "cheap", "low price"];

    private static readonly string[] SalePhrases =
        ["sale", "giam gia", "khuyen mai", "flash", "flash sale", "uu dai", "km", "deal"];

    private static readonly Regex MultiSpace = new(@"\s+", RegexOptions.Compiled);

    public static string Fold(string input)
    {
        if (string.IsNullOrWhiteSpace(input)) return string.Empty;

        var decomposed = input.Normalize(NormalizationForm.FormD);
        var sb = new StringBuilder(decomposed.Length);
        foreach (var ch in decomposed)
        {
            if (CharUnicodeInfo.GetUnicodeCategory(ch) == UnicodeCategory.NonSpacingMark)
                continue;
            sb.Append(ch);
        }

        var lower = sb.ToString().Normalize(NormalizationForm.FormC).ToLowerInvariant();
        lower = lower.Replace('đ', 'd');

        var ascii = new StringBuilder(lower.Length);
        foreach (var ch in lower)
        {
            if (ch is >= 'a' and <= 'z' or >= '0' and <= '9' or ' ')
                ascii.Append(ch);
            else
                ascii.Append(' ');
        }

        return MultiSpace.Replace(ascii.ToString(), " ").Trim();
    }

    /// <summary>Khóa cache ổn định: không phân biệt dấu, hoa/thường, khoảng trắng thừa.</summary>
    public static string NormalizeForCache(string query) => Fold(query);

    public static SearchQueryIntent Parse(string rawQuery)
    {
        var normalized = Fold(rawQuery);

        var terms = new HashSet<string>(
            normalized.Split(' ', StringSplitOptions.RemoveEmptyEntries),
            StringComparer.Ordinal);

        foreach (var (phrase, expansions) in Synonyms)
        {
            if (!ContainsPhrase(normalized, phrase)) continue;
            foreach (var expansion in expansions)
                foreach (var token in expansion.Split(' ', StringSplitOptions.RemoveEmptyEntries))
                    terms.Add(token);
        }

        var (minPrice, maxPrice) = ParsePriceRange(normalized);
        var prefersLowPrice = LowPricePhrases.Any(p => ContainsPhrase(normalized, p));
        var prefersSale = SalePhrases.Any(p => ContainsPhrase(normalized, p));

        return new SearchQueryIntent(
            rawQuery,
            normalized,
            terms.ToList(),
            minPrice,
            maxPrice,
            prefersLowPrice,
            prefersSale);
    }

    /// <summary>
    /// Chấm điểm liên quan local (0..1). Trả về 0 nếu không có bằng chứng liên quan
    /// để sản phẩm không lọt vào pool chỉ vì giá/sale.
    /// </summary>
    public static double Score(
        SearchQueryIntent intent,
        string name,
        string? categoryName,
        string? description,
        decimal effectivePrice,
        bool isOnSale)
    {
        if (string.IsNullOrWhiteSpace(intent.Normalized)) return 0;

        var normName = Fold(name);
        var normCategory = Fold(categoryName ?? string.Empty);
        var normDesc = Fold(description ?? string.Empty);
        var query = intent.Normalized;
        var baseTokens = intent.BaseTokens;

        double score;

        if (normName == query)
        {
            score = 1.0;
        }
        else if (query.Length >= 2 && normName.Contains(query, StringComparison.Ordinal))
        {
            score = 0.92;
        }
        else
        {
            var nameCov = Coverage(baseTokens, normName);
            var catCov = Coverage(baseTokens, normCategory);
            var descCov = Coverage(baseTokens, normDesc);

            score = Math.Max(
                Math.Max(nameCov * 0.78 + (nameCov > 0 ? 0.05 : 0), catCov * 0.62 + (catCov > 0 ? 0.03 : 0)),
                descCov * 0.45);

            var expandedNameHit = intent.Terms.Any(t =>
                t.Length >= 2 && normName.Contains(t, StringComparison.Ordinal));
            var expandedCatHit = intent.Terms.Any(t =>
                t.Length >= 2 && normCategory.Contains(t, StringComparison.Ordinal));

            if (expandedNameHit) score = Math.Max(score, 0.72);
            else if (expandedCatHit) score = Math.Max(score, 0.55);
        }

        // Không có liên quan từ khóa → không khuếch đại bằng giá/sale.
        if (score <= 0) return 0;

        if (intent.MinPrice.HasValue || intent.MaxPrice.HasValue)
        {
            var inRange = (!intent.MinPrice.HasValue || effectivePrice >= intent.MinPrice.Value)
                          && (!intent.MaxPrice.HasValue || effectivePrice <= intent.MaxPrice.Value);
            score += inRange ? 0.08 : -0.15;
        }

        if (intent.PrefersLowPrice)
        {
            var factor = effectivePrice <= 20_000m
                ? 1.0
                : effectivePrice >= 200_000m
                    ? 0.0
                    : (double)((200_000m - effectivePrice) / 180_000m);
            score += 0.08 * factor;
        }

        if (intent.PrefersSale && isOnSale)
            score += 0.08;

        return Math.Clamp(score, 0, 1);
    }

    private static double Coverage(IReadOnlyList<string> queryTokens, string target)
    {
        if (queryTokens.Count == 0 || target.Length == 0) return 0;

        var matched = queryTokens.Count(t => t.Length >= 1 && target.Contains(t, StringComparison.Ordinal));
        return (double)matched / queryTokens.Count;
    }

    private static bool ContainsPhrase(string normalized, string phrase)
    {
        if (string.IsNullOrEmpty(phrase)) return false;
        return Regex.IsMatch(normalized, $@"(?<!\w){Regex.Escape(phrase)}(?!\w)", RegexOptions.CultureInvariant);
    }

    private static (decimal? Min, decimal? Max) ParsePriceRange(string normalized)
    {
        decimal? min = null;
        decimal? max = null;

        var range = Regex.Match(normalized,
            @"(?:tu\s+)?(\d+(?:[.,]\d+)?)\s*(k|nghin|ngan|d|dong|vnd)?\s*(?:-|den|toi)\s*(\d+(?:[.,]\d+)?)\s*(k|nghin|ngan|d|dong|vnd)?");
        if (range.Success)
        {
            min = ParseAmount(range.Groups[1].Value, range.Groups[2].Value);
            max = ParseAmount(range.Groups[3].Value, range.Groups[4].Value);
            if (min.HasValue && max.HasValue && min > max)
                (min, max) = (max, min);
            return (min, max);
        }

        var under = Regex.Match(normalized,
            @"(?:duoi|nho hon|toi da|max|<)\s*(\d+(?:[.,]\d+)?)\s*(k|nghin|ngan|d|dong|vnd)?");
        if (under.Success)
            max = ParseAmount(under.Groups[1].Value, under.Groups[2].Value);

        var over = Regex.Match(normalized,
            @"(?:tren|lon hon|toi thieu|min|>)\s*(\d+(?:[.,]\d+)?)\s*(k|nghin|ngan|d|dong|vnd)?");
        if (over.Success)
            min = ParseAmount(over.Groups[1].Value, over.Groups[2].Value);

        return (min, max);
    }

    private static decimal? ParseAmount(string rawNumber, string rawUnit)
    {
        if (string.IsNullOrWhiteSpace(rawNumber)) return null;

        var cleaned = rawNumber.Replace(".", string.Empty).Replace(",", string.Empty);
        if (!decimal.TryParse(cleaned, NumberStyles.Number, CultureInfo.InvariantCulture, out var value))
            return null;

        var unit = rawUnit?.ToLowerInvariant();
        if (unit is "k" or "nghin" or "ngan")
            value *= 1000;

        return value;
    }
}
