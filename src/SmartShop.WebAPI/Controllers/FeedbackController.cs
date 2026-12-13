using System.Security.Claims;
using MediatR;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using SmartShop.Application.Common.Models;
using SmartShop.Application.Features.Feedback;
using SmartShop.Application.Features.Feedback.Commands.SubmitFeedback;
using SmartShop.Application.Features.Feedback.Commands.UpdateFeedbackStatus;
using SmartShop.Application.Features.Feedback.Queries.GetFeedbacks;
using SmartShop.Application.Features.Feedback.Queries.GetMyFeedback;
using SmartShop.Domain.Enums;
using SmartShop.Domain.Interfaces;

namespace SmartShop.WebAPI.Controllers;

[ApiController]
public class FeedbackController(IMediator mediator) : ControllerBase
{
    private Guid? CurrentUserId =>
        User.Identity?.IsAuthenticated == true &&
        Guid.TryParse(User.FindFirstValue(ClaimTypes.NameIdentifier), out var id)
            ? id
            : null;

    /// <summary>Gửi góp ý từ web (anonymous được) hoặc app tài xế (bắt buộc Courier).</summary>
    [HttpPost("api/feedback")]
    [AllowAnonymous]
    public async Task<ActionResult<ApiResponse<FeedbackDto>>> Submit(
        [FromBody] SubmitFeedbackCommand command,
        CancellationToken ct)
    {
        if (command.Source == FeedbackSource.DriverApp &&
            (CurrentUserId is null || !User.IsInRole("Courier")))
        {
            return Forbid();
        }

        var result = await mediator.Send(command with { UserId = CurrentUserId }, ct);
        return Ok(ApiResponse<FeedbackDto>.Ok(result));
    }

    /// <summary>Danh sách feedback của chính người dùng đang đăng nhập.</summary>
    [HttpGet("api/feedback/mine")]
    [Authorize]
    public async Task<ActionResult<ApiResponse<List<FeedbackDto>>>> GetMine(CancellationToken ct)
    {
        var userId = Guid.Parse(User.FindFirstValue(ClaimTypes.NameIdentifier)!);
        var result = await mediator.Send(new GetMyFeedbackQuery(userId), ct);
        return Ok(ApiResponse<List<FeedbackDto>>.Ok(result));
    }

    [HttpGet("api/admin/feedback")]
    [Authorize(Roles = "Admin")]
    public async Task<ActionResult<ApiResponse<PagedResult<FeedbackDto>>>> GetAll(
        [FromQuery] int page = 1,
        [FromQuery] int pageSize = 20,
        [FromQuery] FeedbackSource? source = null,
        [FromQuery] FeedbackStatus? status = null,
        [FromQuery] FeedbackCategory? category = null,
        CancellationToken ct = default)
    {
        var result = await mediator.Send(
            new GetFeedbacksQuery(page, pageSize, source, status, category), ct);
        return Ok(ApiResponse<PagedResult<FeedbackDto>>.Ok(result));
    }

    [HttpPatch("api/admin/feedback/{id:guid}/status")]
    [Authorize(Roles = "Admin")]
    public async Task<ActionResult<ApiResponse<FeedbackDto>>> UpdateStatus(
        Guid id,
        [FromBody] UpdateFeedbackStatusCommand command,
        CancellationToken ct)
    {
        var result = await mediator.Send(command with { Id = id }, ct);
        return Ok(ApiResponse<FeedbackDto>.Ok(result));
    }
}
