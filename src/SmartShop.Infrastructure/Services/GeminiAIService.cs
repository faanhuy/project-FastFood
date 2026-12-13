using System.Net.Http.Json;
using System.Text;
using System.Text.Json;
using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.Logging;
using SmartShop.Domain.Common.Exceptions;
using SmartShop.Application.Common.Interfaces;
using System.Runtime.CompilerServices;

namespace SmartShop.Infrastructure.Services;

public class GeminiAIService : ISemanticKernelService
{
    private readonly HttpClient _http;
    private readonly string _apiKey;
    private readonly string[] _models; // fallback chain
    private readonly ILogger<GeminiAIService> _logger;

    // Delay khi gặp 429/503: 3s → 8s → throw
    private static readonly int[] RetryDelaysMs = [3000, 8000];

    public GeminiAIService(
        IConfiguration configuration,
        ILogger<GeminiAIService> logger,
        IHttpClientFactory httpClientFactory)
    {
        _logger = logger;
        _apiKey = configuration["Gemini:ApiKey"]
            ?? throw new InvalidOperationException("Gemini:ApiKey is not configured.");

        var primary = configuration["Gemini:Model"] ?? "gemini-2.5-flash";
        // Fallback chain: thử lần lượt khi model trước bị 503
        _models = [primary, "gemini-2.0-flash-001", "gemini-2.0-flash-lite-001"];

        _http = httpClientFactory.CreateClient("Gemini");
        _http.BaseAddress = new Uri("https://generativelanguage.googleapis.com");
    }

    // ── Helper: gọi Gemini với model fallback chain + smart retry ─────────
    // Vòng ngoài: thử từng model trong _models
    // Vòng trong: retry 2 lần nếu gặp 429/503 tạm thời
    private async Task<string> CallGeminiAsync(string prompt, int maxTokens, CancellationToken ct)
    {
        var body = new
        {
            contents = new[] { new { parts = new[] { new { text = prompt } } } },
            generationConfig = new { maxOutputTokens = maxTokens, temperature = 0.1 }
        };

        string? lastError = null;

        foreach (var model in _models)
        {
            var url = $"/v1beta/models/{model}:generateContent?key={_apiKey}";
            int maxAttempts = RetryDelaysMs.Length + 1;

            for (int attempt = 1; attempt <= maxAttempts; attempt++)
            {
                HttpResponseMessage response;
                try
                {
                    response = await _http.PostAsJsonAsync(url, body, ct);
                }
                catch (Exception ex)
                {
                    _logger.LogError(ex, "Network error calling Gemini [{Model}].", model);
                    lastError = "network";
                    break; // thử model tiếp theo
                }

                if (response.IsSuccessStatusCode)
                {
                    if (model != _models[0])
                        _logger.LogInformation("Gemini fallback succeeded with [{Model}].", model);
                    return await ExtractTextFromResponse(response, ct);
                }

                var statusCode = (int)response.StatusCode;
                var errorBody = await response.Content.ReadAsStringAsync(ct);

                if (statusCode is 429 or 503)
                {
                    // Hết quota ngày → skip model này, thử model tiếp theo
                    if (IsQuotaExhausted(errorBody))
                    {
                        _logger.LogWarning("Gemini [{Model}] daily quota exhausted, trying next model.", model);
                        lastError = "quota";
                        break;
                    }

                    // 503 tạm thời → retry trong cùng model
                    if (attempt < maxAttempts)
                    {
                        var delay = ParseRetryDelayMs(errorBody) ?? RetryDelaysMs[attempt - 1];
                        _logger.LogWarning("Gemini [{Model}] {Status} attempt {A}/{Max}, retry in {D}ms.",
                            model, statusCode, attempt, maxAttempts, delay);
                        await Task.Delay(delay, ct);
                        continue;
                    }

                    // Hết retry trong model này → thử model tiếp theo
                    _logger.LogWarning("Gemini [{Model}] {Status} after {Max} attempts, trying next model.",
                        model, statusCode, maxAttempts);
                    lastError = "overload";
                    break;
                }

                // Lỗi không thể retry (400, 401...) → throw ngay
                _logger.LogError("Gemini [{Model}] HTTP {Status}: {Body}", model, statusCode, errorBody);
                throw new ServiceUnavailableException($"Dịch vụ AI lỗi: HTTP {statusCode}");
            }
        }

        // Tất cả models đều thất bại
        var msg = lastError switch
        {
            "quota" => "Dịch vụ AI đã đạt giới hạn sử dụng hôm nay. Vui lòng thử lại vào ngày mai.",
            "overload" => "Dịch vụ AI đang quá tải. Vui lòng thử lại sau vài giây.",
            _ => "Không thể kết nối đến dịch vụ AI. Vui lòng thử lại sau."
        };
        throw new ServiceUnavailableException(msg);
    }

    /// Kiểm tra lỗi hết quota ngày (limit đã cạn kiệt, retry vô ích)
    private static bool IsQuotaExhausted(string errorBody)
    {
        try
        {
            using var doc = JsonDocument.Parse(errorBody);
            if (!doc.RootElement.TryGetProperty("error", out var err)) return false;

            // Quota per-day violation → không retry
            if (err.TryGetProperty("details", out var details))
                foreach (var detail in details.EnumerateArray())
                    if (detail.TryGetProperty("violations", out var violations))
                        foreach (var v in violations.EnumerateArray())
                            if (v.TryGetProperty("quotaId", out var qid) &&
                                qid.GetString()?.Contains("PerDay", StringComparison.OrdinalIgnoreCase) == true)
                                return true;
        }
        catch { /* ignore parse errors */ }
        return false;
    }

    /// Đọc retryDelay từ Gemini error response, trả về milliseconds
    private static int? ParseRetryDelayMs(string errorBody)
    {
        try
        {
            using var doc = JsonDocument.Parse(errorBody);
            if (!doc.RootElement.TryGetProperty("error", out var err)) return null;
            if (!err.TryGetProperty("details", out var details)) return null;

            foreach (var detail in details.EnumerateArray())
                if (detail.TryGetProperty("retryDelay", out var rd))
                {
                    // Format: "17s" hoặc "17.5s"
                    var raw = rd.GetString() ?? "";
                    var seconds = raw.TrimEnd('s');
                    if (double.TryParse(seconds, System.Globalization.NumberStyles.Any,
                        System.Globalization.CultureInfo.InvariantCulture, out var s))
                        return (int)(s * 1000);
                }
        }
        catch { /* ignore */ }
        return null;
    }

    // ── Helper: trích text từ response (bỏ qua thinking parts) ───────────
    private static async Task<string> ExtractTextFromResponse(HttpResponseMessage response, CancellationToken ct)
    {
        using var doc = await JsonDocument.ParseAsync(
            await response.Content.ReadAsStreamAsync(ct), cancellationToken: ct);

        var parts = doc.RootElement
            .GetProperty("candidates")[0]
            .GetProperty("content")
            .GetProperty("parts");

        var sb = new StringBuilder();
        foreach (var part in parts.EnumerateArray())
        {
            // Gemini 2.5 thinking model có part {thought: true} → bỏ qua
            if (part.TryGetProperty("thought", out var thought) && thought.GetBoolean())
                continue;
            if (part.TryGetProperty("text", out var textProp))
                sb.Append(textProp.GetString());
        }
        return sb.ToString();
    }

    // ── Helper: tìm JSON array [...] đầu tiên trong text ─────────────────
    private IReadOnlyList<(Guid Id, double Score)> ParseRankedJson(string rawText)
    {
        _logger.LogDebug("Gemini raw response: {Text}", rawText);

        var start = rawText.IndexOf('[');
        var end = rawText.LastIndexOf(']');

        if (start < 0 || end <= start)
        {
            _logger.LogWarning("Gemini response contains no JSON array. Raw: {Text}", rawText);
            return [];
        }

        try
        {
            var json = rawText[start..(end + 1)];
            using var doc = JsonDocument.Parse(json);
            var ranked = new List<(Guid Id, double Score)>();
            foreach (var item in doc.RootElement.EnumerateArray())
            {
                if (!item.TryGetProperty("id", out var idProp)) continue;
                var score = item.TryGetProperty("score", out var s) ? s.GetDouble() : 1.0;
                if (Guid.TryParse(idProp.GetString(), out var guid))
                    ranked.Add((guid, score));
            }
            _logger.LogInformation("Gemini returned {Count} ranked items.", ranked.Count);
            return ranked;
        }
        catch (JsonException ex)
        {
            _logger.LogError(ex, "Failed to parse Gemini JSON. Extracted: {Json}", rawText[start..(end + 1)]);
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

        var productJson = JsonSerializer.Serialize(productList);
        var prompt =
            $"Bạn là công cụ tìm kiếm thực phẩm và thương mại điện tử tiếng Việt.\n\n" +
            "NGỮ NGHĨA TIẾNG VIỆT:\n" +
            "- burger/bơ gơ/hamburger → burger | gà rán/fried chicken → gà rán | pizza → pizza\n" +
            "- đồ uống/nước → beverages | rẻ/giá rẻ → giá thấp | cay/spicy → đồ cay\n" +
            "- điện thoại/smartphone | máy tính/laptop | tai nghe/earbuds\n\n" +
            "GỢI Ý GIÁ: 'rẻ'=giá<100000 | 'bình dân'=50000-200000 | 'cao cấp'=giá cao\n\n" +
            $"Truy vấn tìm kiếm: \"{query}\"\n\n" +
            $"Danh sách sản phẩm:\n{productJson}\n\n" +
            $"Tìm tối đa {topN} sản phẩm phù hợp nhất. Xem xét tên, mô tả, và giá.\n" +
            "Trả về JSON array: [{\"id\":\"<id-chính-xác>\",\"score\":0.95},...]\n" +
            "Quy tắc:\n" +
            "- Sao chép id CHÍNH XÁC như trong danh sách\n" +
            "- score 0.0-1.0: khớp tên=0.95+, khớp loại=0.7+, liên quan=0.4+, không liên quan<0.3\n" +
            "- Nếu query đề cập giá, ưu tiên sản phẩm đúng khoảng giá đó\n" +
            "- Sắp xếp score giảm dần\n" +
            "- Chỉ trả [] nếu thực sự không có sản phẩm nào liên quan\n" +
            "Chỉ output JSON array, không có text hay markdown.";

        try
        {
            var rawText = await CallGeminiAsync(prompt, 1024, ct);
            return ParseRankedJson(rawText);
        }
        catch (ServiceUnavailableException) { throw; }
        catch (Exception ex)
        {
            _logger.LogError(ex, "Unexpected error in SemanticSearch.");
            throw new ServiceUnavailableException("Tìm kiếm AI thất bại. Vui lòng thử lại sau.");
        }
    }

    // ── RerankSearch: compact index format ───────────────────────────────
    public async Task<IReadOnlyList<(Guid Id, double Score)>> RerankSearchAsync(
        string query,
        IReadOnlyList<SearchRankCandidate> candidates,
        int topN,
        CancellationToken ct = default)
    {
        if (candidates.Count == 0) return [];

        var catalog = string.Join("\n", candidates.Select((c, index) =>
            $"{index + 1}|{Truncate(c.Name, 80)}|{Truncate(c.CategoryName, 40)}|{c.EffectivePrice:0}|{(c.IsOnSale ? "sale" : "normal")}"));

        var prompt =
            "Bạn là bộ xếp hạng tìm kiếm sản phẩm của SmartShop (thực phẩm và đồ dùng hằng ngày).\n" +
            "Xếp hạng sản phẩm theo độ liên quan với truy vấn khách. Hiểu tiếng Việt không dấu và từ đồng nghĩa.\n" +
            "Khớp tên > khớp danh mục > liên quan. Ưu tiên giá thấp nếu khách hỏi rẻ/giá thấp; ưu tiên tag sale nếu khách hỏi giảm giá/sale.\n" +
            $"Truy vấn: \"{query}\"\n" +
            "Danh sách (index|tên|danh mục|giá|tag):\n" + catalog + "\n" +
            $"Chỉ trả JSON array tối đa {topN} mục, score giảm dần: [{{\"i\":1,\"s\":0.95}}]. Trả [] nếu không liên quan. Không giải thích.";

        try
        {
            var rawText = await CallGeminiAsync(prompt, Math.Clamp(topN * 24 + 64, 96, 256), ct);
            return ParseIndexedRankedJson(rawText, candidates);
        }
        catch (ServiceUnavailableException) { throw; }
        catch (Exception ex)
        {
            _logger.LogError(ex, "Unexpected error in Gemini RerankSearch.");
            throw new ServiceUnavailableException("Tìm kiếm AI thất bại. Vui lòng thử lại sau.");
        }
    }

    private IReadOnlyList<(Guid Id, double Score)> ParseIndexedRankedJson(
        string rawText, IReadOnlyList<SearchRankCandidate> candidates)
    {
        var start = rawText.IndexOf('[');
        var end = rawText.LastIndexOf(']');
        if (start < 0 || end <= start) return [];

        try
        {
            using var doc = JsonDocument.Parse(rawText[start..(end + 1)]);
            var ranked = new List<(Guid Id, double Score)>();

            foreach (var item in doc.RootElement.EnumerateArray())
            {
                Guid? id = null;
                var hasIndexField = item.TryGetProperty("i", out var indexProp)
                                    || item.TryGetProperty("index", out indexProp);

                if (hasIndexField)
                {
                    var index = indexProp.ValueKind == JsonValueKind.Number
                        ? indexProp.GetInt32()
                        : indexProp.ValueKind == JsonValueKind.String && int.TryParse(indexProp.GetString(), out var parsed)
                            ? parsed
                            : 0;

                    if (index >= 1 && index <= candidates.Count)
                        id = candidates[index - 1].Id;
                }
                else if (item.TryGetProperty("id", out var idProp)
                         && Guid.TryParse(idProp.GetString(), out var guid))
                {
                    id = guid;
                }

                if (!id.HasValue) continue;

                var score = 1.0;
                if (item.TryGetProperty("s", out var scoreProp) || item.TryGetProperty("score", out scoreProp))
                {
                    if (scoreProp.ValueKind == JsonValueKind.Number)
                        score = scoreProp.GetDouble();
                    else if (scoreProp.ValueKind == JsonValueKind.String &&
                             double.TryParse(scoreProp.GetString(), System.Globalization.NumberStyles.Any,
                                 System.Globalization.CultureInfo.InvariantCulture, out var parsedScore))
                        score = parsedScore;
                }

                ranked.Add((id.Value, Math.Clamp(score, 0, 1)));
            }

            return ranked
                .GroupBy(x => x.Id)
                .Select(g => (Id: g.Key, Score: g.Max(x => x.Score)))
                .OrderByDescending(x => x.Score)
                .ToList();
        }
        catch (JsonException ex)
        {
            _logger.LogError(ex, "Failed to parse Gemini rerank JSON.");
            return [];
        }
    }

    private static string Truncate(string value, int maxLength)
        => value.Length <= maxLength ? value : value[..maxLength];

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
                desc = p.Description.Length > 80 ? p.Description[..80] : p.Description
            })
            .ToList();

        if (candidateList.Count == 0) return [];

        var sourceObj = new { id = source.Id.ToString(), name = source.Name };
        var prompt =
            $"E-commerce recommendation. Source product: {JsonSerializer.Serialize(sourceObj)}\n\n" +
            $"Candidate products:\n{JsonSerializer.Serialize(candidateList)}\n\n" +
            $"Return a JSON array of up to {count} most similar products.\n" +
            "Format: [{\"id\":\"<exact-id>\",\"score\":0.92},...]\n" +
            "Rules: copy IDs exactly, sort by similarity descending, return [] if none match.\n" +
            "Output JSON array only, no markdown, no explanation.";

        try
        {
            var rawText = await CallGeminiAsync(prompt, 1024, ct);
            return ParseRankedJson(rawText);
        }
        catch (ServiceUnavailableException) { throw; }
        catch (Exception ex)
        {
            _logger.LogError(ex, "Unexpected error in GetRecommendations.");
            throw new ServiceUnavailableException("Gợi ý sản phẩm thất bại. Vui lòng thử lại sau.");
        }
    }

    // ── ChatAsync (chatbot RAG) ───────────────────────────────────────────
    public async Task<string> ChatAsync(
        string systemPrompt, string userMessage, CancellationToken ct = default)
    {
        var fullPrompt = $"{systemPrompt}\n\nUser: {userMessage}";
        return await CallGeminiAsync(fullPrompt, 1024, ct);
    }

    // ── GenerateDescription ───────────────────────────────────────────────
    public async Task<string> GenerateProductDescriptionAsync(
        string productName, string categoryName, CancellationToken ct = default)
    {
        var prompt =
            $"Viết mô tả sản phẩm thương mại điện tử bằng tiếng Việt, 2-3 câu, nêu bật lợi ích chính.\n" +
            $"Sản phẩm: {productName}\nDanh mục: {categoryName}\n" +
            "Chỉ trả về nội dung mô tả, không có tiêu đề hay ghi chú thêm.";

        return await CallGeminiAsync(prompt, 512, ct);
    }
    public async IAsyncEnumerable<string> ChatStreamAsync(
        string systemPrompt, string userMessage,
        [EnumeratorCancellation] CancellationToken ct = default)
    {
        yield return await ChatAsync(systemPrompt, userMessage, ct);
    }
}
