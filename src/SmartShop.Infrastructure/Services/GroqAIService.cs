using System.Net.Http.Json;
using System.Text.Json;
using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.Logging;
using SmartShop.Domain.Common.Exceptions;
using SmartShop.Application.Common.Interfaces;
using System.Runtime.CompilerServices;

namespace SmartShop.Infrastructure.Services;

/// <summary>
/// AI service dùng Groq API (free tier: 6000 req/min, 500K tokens/day).
/// Model: openai/gpt-oss-120b — hiểu tiếng Việt tốt, phản hồi nhanh.
/// </summary>
public class GroqAIService : ISemanticKernelService
{
    private readonly HttpClient _http;
    private readonly string _model;
    private readonly ILogger<GroqAIService> _logger;

    public GroqAIService(
        IConfiguration configuration,
        ILogger<GroqAIService> logger,
        IHttpClientFactory httpClientFactory)
    {
        _logger = logger;
        var key = configuration["Groq:ApiKey"]
            ?? throw new InvalidOperationException("Groq:ApiKey is not configured.");
        _model = configuration["Groq:Model"] ?? "openai/gpt-oss-120b";

        _http = httpClientFactory.CreateClient("Groq");
        _http.BaseAddress = new Uri("https://api.groq.com");
        _http.DefaultRequestHeaders.Add("Authorization", $"Bearer {key}");
    }

    // ── Core: gọi Groq Chat Completions API ──────────────────────────────
    private async Task<string> CallGroqAsync(
        string systemPrompt, string userPrompt, int maxTokens, CancellationToken ct)
    {
        var body = new
        {
            model = _model,
            messages = new object[]
            {
                new { role = "system", content = systemPrompt },
                new { role = "user",   content = userPrompt   }
            },
            temperature = 0.0,   // deterministic — quan trọng cho ranking
            max_tokens = maxTokens
        };

        HttpResponseMessage response;
        try
        {
            response = await _http.PostAsJsonAsync("/openai/v1/chat/completions", body, ct);
        }
        catch (Exception ex)
        {
            _logger.LogError(ex, "Network error calling Groq API.");
            throw new ServiceUnavailableException("Không thể kết nối đến dịch vụ AI. Vui lòng thử lại sau.");
        }

        if (!response.IsSuccessStatusCode)
        {
            var statusCode = (int)response.StatusCode;
            var errorBody = await response.Content.ReadAsStringAsync(ct);
            _logger.LogError("Groq API HTTP {Status}: {Body}", statusCode, errorBody);

            if (statusCode == 429)
                throw new ServiceUnavailableException("Dịch vụ AI tạm thời không khả dụng (rate limit). Vui lòng thử lại sau.");

            throw new ServiceUnavailableException($"Dịch vụ AI lỗi: HTTP {statusCode}");
        }

        using var doc = await JsonDocument.ParseAsync(
            await response.Content.ReadAsStreamAsync(ct), cancellationToken: ct);

        return doc.RootElement
            .GetProperty("choices")[0]
            .GetProperty("message")
            .GetProperty("content")
            .GetString() ?? string.Empty;
    }

    // ── Parse JSON array [{id, score}] từ response ────────────────────────
    private IReadOnlyList<(Guid Id, double Score)> ParseRankedJson(string rawText)
    {
        _logger.LogDebug("Groq raw response: {Text}", rawText);

        var start = rawText.IndexOf('[');
        var end = rawText.LastIndexOf(']');
        if (start < 0 || end <= start)
        {
            _logger.LogWarning("Groq response has no JSON array. Raw: {Text}", rawText);
            return [];
        }

        try
        {
            using var doc = JsonDocument.Parse(rawText[start..(end + 1)]);
            var ranked = new List<(Guid Id, double Score)>();
            foreach (var item in doc.RootElement.EnumerateArray())
            {
                if (!item.TryGetProperty("id", out var idProp)) continue;
                var score = item.TryGetProperty("score", out var s) ? s.GetDouble() : 1.0;
                if (Guid.TryParse(idProp.GetString(), out var guid))
                    ranked.Add((guid, score));
            }
            _logger.LogInformation("Groq returned {Count} ranked items.", ranked.Count);
            return ranked;
        }
        catch (JsonException ex)
        {
            _logger.LogError(ex, "Failed to parse Groq JSON.");
            return [];
        }
    }

    // ── SemanticSearch ────────────────────────────────────────────────────
    public async Task<IReadOnlyList<(Guid Id, double Score)>> SemanticSearchAsync(
        string query,
        IEnumerable<(Guid Id, string Name, string Description)> candidates,
        int topN,
        CancellationToken ct = default)
    {
        var productList = candidates
            .Select(p => new
            {
                id = p.Id.ToString(),
                name = p.Name,
                desc = p.Description.Length > 200 ? p.Description[..200] : p.Description
            })
            .ToList();

        if (productList.Count == 0) return [];

        const string system =
            "You are a Vietnamese food/e-commerce semantic search engine with deep product knowledge.\n\n" +
            "BRAND RELATIONSHIPS:\n" +
            "- Xiaomi brand family: Xiaomi, Redmi, POCO, Black Shark\n" +
            "- Samsung brand family: Samsung, Galaxy\n" +
            "- Apple brand family: Apple, iPhone, MacBook, AirPods, iPad\n" +
            "- ASUS brand family: ASUS, ROG, VivoBook, ZenBook\n" +
            "- Lenovo brand family: Lenovo, ThinkPad, IdeaPad, Legion\n\n" +
            "VIETNAMESE FOOD SYNONYMS:\n" +
            "- burger / bơ gơ / hamburger → burger products\n" +
            "- gà rán / fried chicken / crispy chicken → fried chicken products\n" +
            "- pizza / bánh pizza → pizza products\n" +
            "- đồ uống / nước / drink → beverage products\n" +
            "- salad / rau trộn → salad products\n" +
            "- ngon / ngon miệng / hấp dẫn → high-quality food\n" +
            "- rẻ / tiết kiệm / giá tốt → low price products\n" +
            "- cay / spicy → spicy food\n\n" +
            "GENERAL E-COMMERCE SYNONYMS:\n" +
            "- điện thoại / smartphone → phone products\n" +
            "- quần áo / thời trang → fashion/clothing\n" +
            "- tai nghe / earbuds / headphones → audio\n" +
            "- máy tính / laptop / notebook → computer products\n\n" +
            "PRICE MATCHING:\n" +
            "- 'rẻ' / 'giá rẻ' → prefer price < 100000\n" +
            "- 'vừa túi tiền' / 'bình dân' → prefer price 50000-200000\n" +
            "- 'cao cấp' / 'premium' → prefer high price items\n\n" +
            "Always respond with a valid JSON array only, no explanation.";

        var user =
            $"Search query: \"{query}\"\n\n" +
            $"Product catalog:\n{JsonSerializer.Serialize(productList)}\n\n" +
            $"Find the top {topN} most relevant products. Apply brand knowledge, food synonyms, and price hints.\n" +
            "Return JSON array: [{\"id\":\"<exact-guid>\",\"score\":0.95}, ...]\n" +
            "Rules:\n" +
            "- Copy IDs EXACTLY as provided\n" +
            "- score 0.0-1.0: exact name match=0.95+, brand/food match=0.85+, category match=0.6+, partial=0.3+\n" +
            "- If query mentions price range, boost products matching that range\n" +
            "- Sort by score descending\n" +
            "- Include all products with score >= 0.3\n" +
            "- Return [] only if truly nothing is relevant\n" +
            "Output JSON array only, no text before or after.";

        try
        {
            var rawText = await CallGroqAsync(system, user, 1024, ct);
            return ParseRankedJson(rawText);
        }
        catch (ServiceUnavailableException) { throw; }
        catch (Exception ex)
        {
            _logger.LogError(ex, "Unexpected error in Groq SemanticSearch.");
            throw new ServiceUnavailableException("Tìm kiếm AI thất bại. Vui lòng thử lại sau.");
        }
    }

    // ── GetRecommendations ────────────────────────────────────────────────
    public async Task<IReadOnlyList<(Guid Id, double Score)>> GetRecommendationsAsync(
        (Guid Id, string Name, string Description) source,
        IEnumerable<(Guid Id, string Name, string Description)> candidates,
        int count,
        CancellationToken ct = default)
    {
        var candidateList = candidates
            .Select(p => new
            {
                id = p.Id.ToString(),
                name = p.Name,
                desc = p.Description.Length > 100 ? p.Description[..100] : p.Description
            })
            .ToList();

        if (candidateList.Count == 0) return [];

        const string system =
            "You are a Vietnamese e-commerce recommendation engine. " +
            "Find products that are similar, complementary, or in the same category. " +
            "Always respond with a valid JSON array only, no explanation.";

        var user =
            $"Source product: {JsonSerializer.Serialize(new { id = source.Id.ToString(), name = source.Name })}\n\n" +
            $"Candidates:\n{JsonSerializer.Serialize(candidateList)}\n\n" +
            $"Return the top {count} most similar/related products as JSON array:\n" +
            "[{\"id\":\"<exact-guid>\",\"score\":0.92}, ...]\n" +
            "Rules:\n" +
            "- Copy IDs exactly as given\n" +
            "- score: 0.0-1.0 based on similarity\n" +
            "- Sort by score descending\n" +
            "Output JSON array only.";

        try
        {
            var rawText = await CallGroqAsync(system, user, 1024, ct);
            return ParseRankedJson(rawText);
        }
        catch (ServiceUnavailableException) { throw; }
        catch (Exception ex)
        {
            _logger.LogError(ex, "Unexpected error in Groq GetRecommendations.");
            throw new ServiceUnavailableException("Gợi ý sản phẩm thất bại. Vui lòng thử lại sau.");
        }
    }

    // ── ChatAsync (chatbot RAG) ───────────────────────────────────────────
    public async Task<string> ChatAsync(
        string systemPrompt, string userMessage, CancellationToken ct = default)
    {
        return await CallGroqAsync(systemPrompt, userMessage, 1024, ct);
    }

    // ── GenerateDescription ───────────────────────────────────────────────
    public async Task<string> GenerateProductDescriptionAsync(
        string productName, string categoryName, CancellationToken ct = default)
    {
        const string system =
            "You are a Vietnamese e-commerce copywriter. " +
            "Write compelling 2-3 sentence product descriptions in Vietnamese. " +
            "Highlight key benefits. Be concise and persuasive. " +
            "Return only the description text, no titles or extra commentary.";

        var user = $"Product: {productName}\nCategory: {categoryName}";

        return await CallGroqAsync(system, user, 512, ct);
    }
    public async IAsyncEnumerable<string> ChatStreamAsync(
        string systemPrompt, string userMessage,
        [EnumeratorCancellation] CancellationToken ct = default)
    {
        var body = new
        {
            model = _model,
            messages = new object[]
        {
            new { role = "system", content = systemPrompt },
            new { role = "user",   content = userMessage }
        },
            temperature = 0.0,
            max_tokens = 1024,
            stream = true
        };

        using var request = new HttpRequestMessage(HttpMethod.Post, "/openai/v1/chat/completions")
        {
            Content = JsonContent.Create(body)
        };

        // ResponseHeadersRead: nhận được header là trả về ngay, body đọc dần
        using var response = await _http.SendAsync(request, HttpCompletionOption.ResponseHeadersRead, ct);

        if (!response.IsSuccessStatusCode)
        {
            _logger.LogError("Groq stream HTTP {Status}: {Body}",
                (int)response.StatusCode, await response.Content.ReadAsStringAsync(ct));
            throw new ServiceUnavailableException("Dịch vụ AI tạm thời không khả dụng.");
        }

        await using var stream = await response.Content.ReadAsStreamAsync(ct);
        using var reader = new StreamReader(stream);

        while (await reader.ReadLineAsync(ct) is { } line)     // null = hết stream
        {
            if (!line.StartsWith("data: ")) continue;          // bỏ dòng trống
            var data = line["data: ".Length..];
            if (data == "[DONE]") yield break;

            using var doc = JsonDocument.Parse(data);
            var choices = doc.RootElement.GetProperty("choices");
            if (choices.GetArrayLength() == 0) continue;

            if (choices[0].GetProperty("delta").TryGetProperty("content", out var content)
                && content.GetString() is { Length: > 0 } token)
                yield return token;
        }
    }
}
