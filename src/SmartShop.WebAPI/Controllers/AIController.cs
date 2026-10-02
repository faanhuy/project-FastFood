using System.Text.Json;
using MediatR;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using SmartShop.Application.Common.Models;
using SmartShop.Application.DTOs;
using SmartShop.Application.Features.AI;
using SmartShop.Application.Features.AI.Commands.GenerateDescription;
using SmartShop.Application.Features.AI.Commands.SendMessage;
using SmartShop.Application.Features.AI.Commands.StreamMessage;
using SmartShop.Application.Features.AI.Queries.GetChatHistory;
using SmartShop.Application.Features.AI.Queries.GetRecommendations;
using SmartShop.Application.Features.AI.Queries.SemanticSearch;
using SmartShop.Domain.Interfaces;

namespace SmartShop.WebAPI.Controllers;

[ApiController]
[Route("api/ai")]
public class AIController(IMediator mediator, ILogger<AIController> logger) : ControllerBase
{
    /// <summary>
    /// Semantic search sử dụng AI embeddings (public, không cần auth).
    /// </summary>
    [HttpPost("search")]
    public async Task<ActionResult<ApiResponse<IReadOnlyList<SemanticSearchResultDto>>>> SemanticSearch(
        [FromBody] SemanticSearchRequest request, CancellationToken ct)
    {
        var result = await mediator.Send(new SemanticSearchQuery(request.Query, request.TopN, request.StoreId), ct);
        return Ok(ApiResponse<IReadOnlyList<SemanticSearchResultDto>>.Ok(result));
    }

    /// <summary>
    /// Lấy gợi ý sản phẩm tương tự dựa trên AI embedding (public).
    /// </summary>
    [HttpGet("recommendations/{productId:guid}")]
    public async Task<ActionResult<ApiResponse<IReadOnlyList<ProductDto>>>> GetRecommendations(
        Guid productId, [FromQuery] int count = 5, CancellationToken ct = default)
    {
        var result = await mediator.Send(new GetRecommendationsQuery(productId, count), ct);
        return Ok(ApiResponse<IReadOnlyList<ProductDto>>.Ok(result));
    }

    /// <summary>
    /// Tạo mô tả sản phẩm bằng AI (yêu cầu đăng nhập).
    /// </summary>
    [HttpPost("generate-description")]
    [Authorize]
    public async Task<ActionResult<ApiResponse<string>>> GenerateDescription(
        [FromBody] GenerateDescriptionCommand command, CancellationToken ct)
    {
        var result = await mediator.Send(command, ct);
        return Ok(ApiResponse<string>.Ok(result));
    }

    /// <summary>
    /// Gửi tin nhắn đến AI chatbot và nhận phản hồi dựa trên FAQ (public).
    /// </summary>
    [HttpPost("chat")]
    [AllowAnonymous]
    public async Task<IActionResult> SendMessage([FromBody] SendMessageCommand command, CancellationToken ct)
    {
        var result = await mediator.Send(command, ct);
        return Ok(ApiResponse<SendMessageResponseDto>.Ok(result));
    }

    /// <summary>
    /// Lấy lịch sử hội thoại theo sessionId (public).
    /// </summary>
    [HttpGet("chat/{sessionId:guid}")]
    [AllowAnonymous]
    public async Task<IActionResult> GetChatHistory(Guid sessionId, CancellationToken ct)
    {
        var result = await mediator.Send(new GetChatHistoryQuery(sessionId), ct);
        return Ok(ApiResponse<IReadOnlyList<ChatMessageDto>>.Ok(result));
    }
    [HttpPost("chat/stream")]
    [AllowAnonymous]
    public async Task StreamMessage(
        [FromBody] StreamMessageCommand command,
        [FromServices] ILocalizationService localization,
        CancellationToken ct)
    {
        try
        {
            await foreach (var e in mediator.CreateStream(command, ct))
            {
                if (!Response.HasStarted)       // chỉ set header trước lần ghi đầu
                {
                    Response.ContentType = "text/event-stream";
                    Response.Headers.CacheControl = "no-cache";
                    Response.Headers["X-Accel-Buffering"] = "no";   // nginx: tắt buffering
                }
                await WriteEventAsync(e.Type, e.Data, ct);
            }
            await WriteEventAsync("done", "[DONE]", ct);
        }
        catch (OperationCanceledException) when (ct.IsCancellationRequested)
        {
            logger.LogInformation("Chat stream cancelled by client");
        }
        catch (Exception ex) when (Response.HasStarted)
        {
            // đã gửi 200: không đổi status được, không lộ ex.Message cho client
            logger.LogError(ex, "Chat stream failed");
            var lang = localization.DetectLanguage(Request.Headers.AcceptLanguage.FirstOrDefault());
            await WriteEventAsync("error",
                localization.GetMessage("error.service_unavailable", lang),
                CancellationToken.None);
        }
    }

    private async Task WriteEventAsync(string type, string data, CancellationToken ct)
    {
        // Serialize để token chứa xuống dòng không làm vỡ khung SSE
        await Response.WriteAsync($"event: {type}\ndata: {JsonSerializer.Serialize(data)}\n\n", ct);
        await Response.Body.FlushAsync(ct);
    }
}

public record SemanticSearchRequest(string Query, int TopN = 10, Guid? StoreId = null);
