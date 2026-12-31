using System.Security.Claims;
using MediatR;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using SmartShop.Application.Common.Models;
using SmartShop.Application.Features.Support;

namespace SmartShop.WebAPI.Controllers;

[ApiController]
[Route("api/admin/support")]
[Authorize(Roles = "Admin")]
public class AdminSupportController(IMediator mediator) : ControllerBase
{
    [HttpGet("conversations")]
    public async Task<ActionResult<ApiResponse<List<SupportConversationDto>>>> GetConversations(
        [FromQuery] string? status, CancellationToken ct)
    {
        var result = await mediator.Send(new GetAdminSupportConversationsQuery(status), ct);
        return Ok(ApiResponse<List<SupportConversationDto>>.Ok(result));
    }

    [HttpGet("conversations/{conversationId:guid}/messages")]
    public async Task<ActionResult<ApiResponse<List<SupportMessageDto>>>> GetMessages(
        Guid conversationId, CancellationToken ct)
    {
        var result = await mediator.Send(new GetSupportMessagesQuery(conversationId, AdminAccess: true), ct);
        return Ok(ApiResponse<List<SupportMessageDto>>.Ok(result));
    }

    [HttpPost("conversations/{conversationId:guid}/assign")]
    public async Task<ActionResult<ApiResponse<SupportConversationDto>>> Assign(
        Guid conversationId, CancellationToken ct)
    {
        var staffId = Guid.TryParse(User.FindFirstValue(ClaimTypes.NameIdentifier), out var id)
            ? id
            : throw new UnauthorizedAccessException();
        var result = await mediator.Send(
            new AssignSupportConversationCommand(conversationId, staffId, GetCurrentUserName()), ct);
        return Ok(ApiResponse<SupportConversationDto>.Ok(result));
    }

    [HttpPost("conversations/{conversationId:guid}/close")]
    public async Task<ActionResult<ApiResponse<bool>>> Close(Guid conversationId, CancellationToken ct)
    {
        var result = await mediator.Send(new CloseSupportConversationCommand(conversationId), ct);
        return Ok(ApiResponse<bool>.Ok(result));
    }

    [HttpPost("conversations/{conversationId:guid}/read")]
    public async Task<ActionResult<ApiResponse<bool>>> MarkRead(Guid conversationId, CancellationToken ct)
    {
        var result = await mediator.Send(
            new MarkSupportConversationReadCommand(conversationId, false), ct);
        return Ok(ApiResponse<bool>.Ok(result));
    }

    [HttpGet("unread-count")]
    public async Task<ActionResult<ApiResponse<int>>> GetUnreadCount(CancellationToken ct)
    {
        var result = await mediator.Send(new GetSupportUnreadCountQuery(), ct);
        return Ok(ApiResponse<int>.Ok(result));
    }

    private string? GetCurrentUserName()
    {
        var first = User.FindFirstValue(ClaimTypes.GivenName);
        var last = User.FindFirstValue(ClaimTypes.Surname);
        if (!string.IsNullOrWhiteSpace(first) || !string.IsNullOrWhiteSpace(last))
            return $"{first} {last}".Trim();
        return User.FindFirstValue(ClaimTypes.Name) ?? User.FindFirstValue(ClaimTypes.Email);
    }
}
