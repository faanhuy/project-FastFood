using MediatR;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using SmartShop.Application.Common.Models;
using SmartShop.Application.Features.AppSettings;
using SmartShop.Application.Features.AppSettings.Commands.DeleteAppSetting;
using SmartShop.Application.Features.AppSettings.Commands.UpsertAppSetting;
using SmartShop.Application.Features.AppSettings.Queries.GetAppSettings;

namespace SmartShop.WebAPI.Controllers;

/// <summary>
/// Cấu hình runtime (bảng AppSettings) cho admin. Không thay thế appsettings.json
/// (JWT, connection string...) vì các giá trị đó chỉ đọc lúc khởi động.
/// </summary>
[ApiController]
[Route("api/admin/app-settings")]
[Authorize(Roles = "Admin")]
public class AppSettingsController(IMediator mediator) : ControllerBase
{
    [HttpGet]
    public async Task<ActionResult<ApiResponse<List<AppSettingDto>>>> GetAll(CancellationToken ct)
    {
        var result = await mediator.Send(new GetAppSettingsQuery(), ct);
        return Ok(ApiResponse<List<AppSettingDto>>.Ok(result));
    }

    [HttpPut]
    public async Task<ActionResult<ApiResponse<AppSettingDto>>> Upsert(
        [FromBody] UpsertAppSettingCommand command, CancellationToken ct)
    {
        var result = await mediator.Send(command, ct);
        return Ok(ApiResponse<AppSettingDto>.Ok(result));
    }

    [HttpDelete]
    public async Task<ActionResult<ApiResponse<bool>>> Delete(
        [FromQuery] string key, CancellationToken ct)
    {
        await mediator.Send(new DeleteAppSettingCommand(key), ct);
        return Ok(ApiResponse<bool>.Ok(true));
    }
}
