using System.Security.Claims;
using MediatR;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using SmartShop.Application.Common.Models;
using SmartShop.Application.Features.Support;

namespace SmartShop.WebAPI.Controllers;

[ApiController]
[Route("api/support")]
[AllowAnonymous]
public class SupportController(IMediator mediator) : ControllerBase
{
    [HttpPost("conversations")]
    public async Task<ActionResult<ApiResponse<SupportConversationDto>>> StartConversation(
        [FromBody] StartSupportConversationRequest request,
        CancellationToken ct)
    {
        var customerId = GetCurrentUserId();
        var name = GetCurrentUserName() ?? request.CustomerName;
        var result = await mediator.Send(
            new StartSupportConversationCommand(customerId, request.GuestToken, name), ct);
        return Ok(ApiResponse<SupportConversationDto>.Ok(result));
    }

    [HttpGet("conversations/{conversationId:guid}/messages")]
    public async Task<ActionResult<ApiResponse<List<SupportMessageDto>>>> GetMessages(
        Guid conversationId, [FromQuery] string? guestToken, CancellationToken ct)
    {
        var result = await mediator.Send(
            new GetSupportMessagesQuery(
                conversationId,
                GetCurrentUserId(),
                guestToken,
                AdminAccess: false),
            ct);
        return Ok(ApiResponse<List<SupportMessageDto>>.Ok(result));
    }

    [HttpPost("conversations/{conversationId:guid}/messages")]
    public async Task<ActionResult<ApiResponse<SupportSendResultDto>>> SendMessage(
        Guid conversationId,
        [FromBody] SendSupportMessageRequest request,
        CancellationToken ct)
    {
        var result = await mediator.Send(
            new SendSupportMessageCommand(
                conversationId,
                "Customer",
                GetCurrentUserId(),
                GetCurrentUserName() ?? request.CustomerName,
                request.Content,
                request.GuestToken),
            ct);
        return Ok(ApiResponse<SupportSendResultDto>.Ok(result));
    }

    [HttpPost("conversations/{conversationId:guid}/read")]
    public async Task<ActionResult<ApiResponse<bool>>> MarkRead(Guid conversationId, CancellationToken ct)
    {
        var result = await mediator.Send(
            new MarkSupportConversationReadCommand(conversationId, true), ct);
        return Ok(ApiResponse<bool>.Ok(result));
    }

    private Guid? GetCurrentUserId()
    {
        var claim = User.FindFirstValue(ClaimTypes.NameIdentifier);
        return Guid.TryParse(claim, out var id) ? id : null;
    }

    private string? GetCurrentUserName()
    {
        var first = User.FindFirstValue(ClaimTypes.GivenName);
        var last = User.FindFirstValue(ClaimTypes.Surname);
        if (!string.IsNullOrWhiteSpace(first) || !string.IsNullOrWhiteSpace(last))
            return $"{first} {last}".Trim();
        return User.FindFirstValue(ClaimTypes.Name);
    }
}

public record StartSupportConversationRequest(string? GuestToken, string? CustomerName);
public record SendSupportMessageRequest(string Content, string? CustomerName, string? GuestToken);
