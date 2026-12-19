using MediatR;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using SmartShop.Application.Common.Models;
using SmartShop.Application.Features.Loyalty.Admin.CheckInPrograms;
using SmartShop.Application.Features.Loyalty.Admin.MembershipPrograms;
using SmartShop.Application.Features.Loyalty.Admin.Settings;
using SmartShop.Application.Features.Loyalty.Admin.SpinPrograms;
using SmartShop.Application.Features.Loyalty.Admin.VoucherTemplates;
using SmartShop.Application.Features.Loyalty.Admin.Vouchers;
using SmartShop.Application.Features.Loyalty.Dtos;

namespace SmartShop.WebAPI.Controllers;

[ApiController]
[Route("api/admin/loyalty")]
[Authorize(Roles = "Admin")]
public class AdminLoyaltyController(IMediator mediator) : ControllerBase
{
    public record SetActiveRequest(bool IsActive);

    // ── Cấu hình tích điểm ──────────────────────────────────────────────
    [HttpGet("settings")]
    public async Task<ActionResult<ApiResponse<List<LoyaltySettingDto>>>> GetSettings(CancellationToken ct)
    {
        var result = await mediator.Send(new GetLoyaltySettingsQuery(), ct);
        return Ok(ApiResponse<List<LoyaltySettingDto>>.Ok(result));
    }

    [HttpPut("settings")]
    public async Task<ActionResult<ApiResponse<LoyaltySettingDto>>> UpdateSetting(
        [FromBody] UpdateLoyaltySettingCommand command, CancellationToken ct)
    {
        var result = await mediator.Send(command, ct);
        return Ok(ApiResponse<LoyaltySettingDto>.Ok(result));
    }

    // ── Điểm danh ────────────────────────────────────────────────────────
    [HttpGet("check-in-programs")]
    public async Task<ActionResult<ApiResponse<List<CheckInProgramDto>>>> GetCheckInPrograms(CancellationToken ct)
    {
        var result = await mediator.Send(new GetCheckInProgramsQuery(), ct);
        return Ok(ApiResponse<List<CheckInProgramDto>>.Ok(result));
    }

    [HttpGet("check-in-programs/{id:guid}")]
    public async Task<ActionResult<ApiResponse<CheckInProgramDto>>> GetCheckInProgram(Guid id, CancellationToken ct)
    {
        var result = await mediator.Send(new GetCheckInProgramByIdQuery(id), ct);
        return Ok(ApiResponse<CheckInProgramDto>.Ok(result));
    }

    [HttpPost("check-in-programs")]
    public async Task<ActionResult<ApiResponse<CheckInProgramDto>>> CreateCheckInProgram(
        [FromBody] CreateCheckInProgramCommand command, CancellationToken ct)
    {
        var result = await mediator.Send(command, ct);
        return Ok(ApiResponse<CheckInProgramDto>.Ok(result));
    }

    [HttpPut("check-in-programs/{id:guid}")]
    public async Task<ActionResult<ApiResponse<CheckInProgramDto>>> UpdateCheckInProgram(
        Guid id, [FromBody] UpdateCheckInProgramCommand command, CancellationToken ct)
    {
        var result = await mediator.Send(command with { Id = id }, ct);
        return Ok(ApiResponse<CheckInProgramDto>.Ok(result));
    }

    [HttpPatch("check-in-programs/{id:guid}/active")]
    public async Task<ActionResult<ApiResponse<object?>>> SetCheckInProgramActive(
        Guid id, [FromBody] SetActiveRequest body, CancellationToken ct)
    {
        await mediator.Send(new SetCheckInProgramActiveCommand(id, body.IsActive), ct);
        return Ok(ApiResponse.Ok());
    }

    [HttpDelete("check-in-programs/{id:guid}")]
    public async Task<ActionResult<ApiResponse<object?>>> DeleteCheckInProgram(Guid id, CancellationToken ct)
    {
        await mediator.Send(new DeleteCheckInProgramCommand(id), ct);
        return Ok(ApiResponse.Ok());
    }

    // ── Vòng quay ────────────────────────────────────────────────────────
    [HttpGet("spin-programs")]
    public async Task<ActionResult<ApiResponse<List<SpinProgramDto>>>> GetSpinPrograms(CancellationToken ct)
    {
        var result = await mediator.Send(new GetSpinProgramsQuery(), ct);
        return Ok(ApiResponse<List<SpinProgramDto>>.Ok(result));
    }

    [HttpGet("spin-programs/{id:guid}")]
    public async Task<ActionResult<ApiResponse<SpinProgramDto>>> GetSpinProgram(Guid id, CancellationToken ct)
    {
        var result = await mediator.Send(new GetSpinProgramByIdQuery(id), ct);
        return Ok(ApiResponse<SpinProgramDto>.Ok(result));
    }

    [HttpPost("spin-programs")]
    public async Task<ActionResult<ApiResponse<SpinProgramDto>>> CreateSpinProgram(
        [FromBody] CreateSpinProgramCommand command, CancellationToken ct)
    {
        var result = await mediator.Send(command, ct);
        return Ok(ApiResponse<SpinProgramDto>.Ok(result));
    }

    [HttpPut("spin-programs/{id:guid}")]
    public async Task<ActionResult<ApiResponse<SpinProgramDto>>> UpdateSpinProgram(
        Guid id, [FromBody] UpdateSpinProgramCommand command, CancellationToken ct)
    {
        var result = await mediator.Send(command with { Id = id }, ct);
        return Ok(ApiResponse<SpinProgramDto>.Ok(result));
    }

    [HttpPatch("spin-programs/{id:guid}/active")]
    public async Task<ActionResult<ApiResponse<object?>>> SetSpinProgramActive(
        Guid id, [FromBody] SetActiveRequest body, CancellationToken ct)
    {
        await mediator.Send(new SetSpinProgramActiveCommand(id, body.IsActive), ct);
        return Ok(ApiResponse.Ok());
    }

    [HttpDelete("spin-programs/{id:guid}")]
    public async Task<ActionResult<ApiResponse<object?>>> DeleteSpinProgram(Guid id, CancellationToken ct)
    {
        await mediator.Send(new DeleteSpinProgramCommand(id), ct);
        return Ok(ApiResponse.Ok());
    }

    // ── Hạng thành viên ──────────────────────────────────────────────────
    [HttpGet("membership-programs")]
    public async Task<ActionResult<ApiResponse<List<MembershipProgramDto>>>> GetMembershipPrograms(CancellationToken ct)
    {
        var result = await mediator.Send(new GetMembershipProgramsQuery(), ct);
        return Ok(ApiResponse<List<MembershipProgramDto>>.Ok(result));
    }

    [HttpGet("membership-programs/{id:guid}")]
    public async Task<ActionResult<ApiResponse<MembershipProgramDto>>> GetMembershipProgram(Guid id, CancellationToken ct)
    {
        var result = await mediator.Send(new GetMembershipProgramByIdQuery(id), ct);
        return Ok(ApiResponse<MembershipProgramDto>.Ok(result));
    }

    [HttpPost("membership-programs")]
    public async Task<ActionResult<ApiResponse<MembershipProgramDto>>> CreateMembershipProgram(
        [FromBody] CreateMembershipProgramCommand command, CancellationToken ct)
    {
        var result = await mediator.Send(command, ct);
        return Ok(ApiResponse<MembershipProgramDto>.Ok(result));
    }

    [HttpPut("membership-programs/{id:guid}")]
    public async Task<ActionResult<ApiResponse<MembershipProgramDto>>> UpdateMembershipProgram(
        Guid id, [FromBody] UpdateMembershipProgramCommand command, CancellationToken ct)
    {
        var result = await mediator.Send(command with { Id = id }, ct);
        return Ok(ApiResponse<MembershipProgramDto>.Ok(result));
    }

    [HttpPatch("membership-programs/{id:guid}/active")]
    public async Task<ActionResult<ApiResponse<object?>>> SetMembershipProgramActive(
        Guid id, [FromBody] SetActiveRequest body, CancellationToken ct)
    {
        await mediator.Send(new SetMembershipProgramActiveCommand(id, body.IsActive), ct);
        return Ok(ApiResponse.Ok());
    }

    [HttpDelete("membership-programs/{id:guid}")]
    public async Task<ActionResult<ApiResponse<object?>>> DeleteMembershipProgram(Guid id, CancellationToken ct)
    {
        await mediator.Send(new DeleteMembershipProgramCommand(id), ct);
        return Ok(ApiResponse.Ok());
    }

    // ── Voucher template + cấp voucher ──────────────────────────────────
    [HttpGet("voucher-templates")]
    public async Task<ActionResult<ApiResponse<List<VoucherTemplateDto>>>> GetVoucherTemplates(CancellationToken ct)
    {
        var result = await mediator.Send(new GetVoucherTemplatesQuery(), ct);
        return Ok(ApiResponse<List<VoucherTemplateDto>>.Ok(result));
    }

    [HttpGet("voucher-templates/{id:guid}")]
    public async Task<ActionResult<ApiResponse<VoucherTemplateDto>>> GetVoucherTemplate(Guid id, CancellationToken ct)
    {
        var result = await mediator.Send(new GetVoucherTemplateByIdQuery(id), ct);
        return Ok(ApiResponse<VoucherTemplateDto>.Ok(result));
    }

    [HttpPost("voucher-templates")]
    public async Task<ActionResult<ApiResponse<VoucherTemplateDto>>> CreateVoucherTemplate(
        [FromBody] CreateVoucherTemplateCommand command, CancellationToken ct)
    {
        var result = await mediator.Send(command, ct);
        return Ok(ApiResponse<VoucherTemplateDto>.Ok(result));
    }

    [HttpPut("voucher-templates/{id:guid}")]
    public async Task<ActionResult<ApiResponse<VoucherTemplateDto>>> UpdateVoucherTemplate(
        Guid id, [FromBody] UpdateVoucherTemplateCommand command, CancellationToken ct)
    {
        var result = await mediator.Send(command with { Id = id }, ct);
        return Ok(ApiResponse<VoucherTemplateDto>.Ok(result));
    }

    [HttpPatch("voucher-templates/{id:guid}/active")]
    public async Task<ActionResult<ApiResponse<object?>>> SetVoucherTemplateActive(
        Guid id, [FromBody] SetActiveRequest body, CancellationToken ct)
    {
        await mediator.Send(new SetVoucherTemplateActiveCommand(id, body.IsActive), ct);
        return Ok(ApiResponse.Ok());
    }

    [HttpDelete("voucher-templates/{id:guid}")]
    public async Task<ActionResult<ApiResponse<object?>>> DeleteVoucherTemplate(Guid id, CancellationToken ct)
    {
        await mediator.Send(new DeleteVoucherTemplateCommand(id), ct);
        return Ok(ApiResponse.Ok());
    }

    [HttpPost("vouchers/grant")]
    public async Task<ActionResult<ApiResponse<List<UserVoucherDto>>>> GrantVoucher(
        [FromBody] GrantVoucherCommand command, CancellationToken ct)
    {
        var result = await mediator.Send(command, ct);
        return Ok(ApiResponse<List<UserVoucherDto>>.Ok(result));
    }
}
