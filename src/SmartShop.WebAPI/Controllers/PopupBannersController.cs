using MediatR;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using SmartShop.Application.Common.Models;
using SmartShop.Application.Features.PopupBanners;
using SmartShop.Application.Features.PopupBanners.Commands.CreatePopupBanner;
using SmartShop.Application.Features.PopupBanners.Commands.DeletePopupBanner;
using SmartShop.Application.Features.PopupBanners.Commands.TogglePopupBanner;
using SmartShop.Application.Features.PopupBanners.Commands.UpdatePopupBanner;
using SmartShop.Application.Features.PopupBanners.Queries.GetActivePopupBanners;
using SmartShop.Application.Features.PopupBanners.Queries.GetPopupBanners;

namespace SmartShop.WebAPI.Controllers;

[ApiController]
public class PopupBannersController(IMediator mediator) : ControllerBase
{
    /// <summary>Popup đang hoạt động tại thời điểm hiện tại (public, cho storefront).</summary>
    [HttpGet("api/popup-banners/active")]
    [AllowAnonymous]
    public async Task<ActionResult<ApiResponse<List<PopupBannerDto>>>> GetActive(CancellationToken ct)
    {
        var result = await mediator.Send(new GetActivePopupBannersQuery(), ct);
        return Ok(ApiResponse<List<PopupBannerDto>>.Ok(result));
    }

    [HttpGet("api/admin/popup-banners")]
    [Authorize(Roles = "Admin")]
    public async Task<ActionResult<ApiResponse<List<PopupBannerDto>>>> GetAll(CancellationToken ct)
    {
        var result = await mediator.Send(new GetPopupBannersQuery(), ct);
        return Ok(ApiResponse<List<PopupBannerDto>>.Ok(result));
    }

    [HttpPost("api/admin/popup-banners")]
    [Authorize(Roles = "Admin")]
    public async Task<ActionResult<ApiResponse<PopupBannerDto>>> Create(
        [FromBody] CreatePopupBannerCommand command,
        CancellationToken ct)
    {
        var result = await mediator.Send(command, ct);
        return Ok(ApiResponse<PopupBannerDto>.Ok(result));
    }

    [HttpPut("api/admin/popup-banners/{id:guid}")]
    [Authorize(Roles = "Admin")]
    public async Task<ActionResult<ApiResponse<PopupBannerDto>>> Update(
        Guid id,
        [FromBody] UpdatePopupBannerCommand command,
        CancellationToken ct)
    {
        var result = await mediator.Send(command with { Id = id }, ct);
        return Ok(ApiResponse<PopupBannerDto>.Ok(result));
    }

    [HttpPatch("api/admin/popup-banners/{id:guid}/toggle")]
    [Authorize(Roles = "Admin")]
    public async Task<ActionResult<ApiResponse<PopupBannerDto>>> Toggle(Guid id, CancellationToken ct)
    {
        var result = await mediator.Send(new TogglePopupBannerCommand(id), ct);
        return Ok(ApiResponse<PopupBannerDto>.Ok(result));
    }

    [HttpDelete("api/admin/popup-banners/{id:guid}")]
    [Authorize(Roles = "Admin")]
    public async Task<ActionResult<ApiResponse<bool>>> Delete(Guid id, CancellationToken ct)
    {
        var result = await mediator.Send(new DeletePopupBannerCommand(id), ct);
        return Ok(ApiResponse<bool>.Ok(result));
    }
}
