using System.Runtime.CompilerServices;

namespace SmartShop.Application.Common.Interfaces;

/// <summary>
/// Ứng viên rút gọn gửi cho LLM rerank trong tìm kiếm sản phẩm.
/// </summary>
public record SearchRankCandidate(
    Guid Id,
    string Name,
    string CategoryName,
    decimal EffectivePrice,
    decimal BasePrice,
    bool IsOnSale);

public interface ISemanticKernelService
{
    /// <summary>
    /// Dùng Claude để xếp hạng sản phẩm theo độ liên quan với query.
    /// Trả về danh sách (Id, Score) sắp xếp theo score giảm dần.
    /// </summary>
    Task<IReadOnlyList<(Guid Id, double Score)>> SemanticSearchAsync(
        string query,
        IEnumerable<(Guid Id, string Name, string Description)> candidates,
        int topN,
        CancellationToken ct = default);

    /// <summary>
    /// Rerank danh sách ứng viên đã được lọc/enrich sẵn (category, giá hiệu lực, sale).
    /// Prompt gọn dùng index thay GUID để tiết kiệm token.
    /// </summary>
    Task<IReadOnlyList<(Guid Id, double Score)>> RerankSearchAsync(
        string query,
        IReadOnlyList<SearchRankCandidate> candidates,
        int topN,
        CancellationToken ct = default);

    /// <summary>
    /// Dùng Claude để tìm sản phẩm tương tự với sản phẩm gốc.
    /// Trả về danh sách (Id, Score) sắp xếp theo độ tương tự giảm dần.
    /// </summary>
    Task<IReadOnlyList<(Guid Id, double Score)>> GetRecommendationsAsync(
        (Guid Id, string Name, string Description) source,
        IEnumerable<(Guid Id, string Name, string Description)> candidates,
        int count,
        CancellationToken ct = default);

    Task<string> GenerateProductDescriptionAsync(string productName, string categoryName, CancellationToken ct = default);

    /// <summary>
    /// Gọi LLM với system prompt + user message, dùng cho chatbot RAG.
    /// </summary>
    Task<string> ChatAsync(string systemPrompt, string userMessage, CancellationToken ct = default);
    /// <summary>
    /// Gọi LLM với system prompt + user message, trả về kết quả theo luồng.
    /// Dùng cho chatbot RAG khi cần hiển thị kết quả từng phần.
    /// </summary>
    IAsyncEnumerable<string> ChatStreamAsync(
        string systemPrompt, string userMessage,
        CancellationToken ct = default);
}
