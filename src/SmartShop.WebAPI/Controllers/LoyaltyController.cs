using System.Security.Claims;
using MediatR;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using SmartShop.Application.Common.Models;
using SmartShop.Application.Features.Loyalty.Customer.CheckIn;
using SmartShop.Application.Features.Loyalty.Customer.Membership;
using SmartShop.Application.Features.Loyalty.Customer.Spin;
using SmartShop.Application.Features.Loyalty.Customer.Vouchers;
using SmartShop.Application.Features.Loyalty.Dtos;
using SmartShop.Application.Features.Loyalty.Queries.GetLoyaltyAccount;
using SmartShop.Application.Features.Loyalty.Queries.GetPointTransactions;
using SmartShop.Domain.Interfaces;

namespace SmartShop.WebAPI.Controllers;

[ApiController]
[Route("api/loyalty")]
[Authorize]
public class LoyaltyController(IMediator mediator) : ControllerBase
{
    private Guid CurrentUserId =>
        Guid.Parse(User.FindFirstValue(ClaimTypes.NameIdentifier)!);

    public record SpinRequest(Guid ProgramId, string ClientRequestId);
    public record ConvertTicketsRequest(Guid ProgramId, int Tickets);

    /// <summary>Get loyalty account info including tier and points balance</summary>
    [HttpGet]
    public async Task<ActionResult<ApiResponse<LoyaltyAccountDto>>> GetAccount(CancellationToken ct)
    {
        var result = await mediator.Send(new GetLoyaltyAccountQuery(CurrentUserId), ct);
        return Ok(ApiResponse<LoyaltyAccountDto>.Ok(result));
    }

    /// <summary>Get loyalty transaction history (paginated)</summary>
    [HttpGet("transactions")]
    public async Task<ActionResult<ApiResponse<PagedResult<PointTransactionDto>>>> GetTransactions(
        [FromQuery] int page = 1,
        [FromQuery] int pageSize = 20,
        CancellationToken ct = default)
    {
        var result = await mediator.Send(
            new GetPointTransactionsQuery(CurrentUserId, page, pageSize), ct);
        return Ok(ApiResponse<PagedResult<PointTransactionDto>>.Ok(result));
    }

    // ── Điểm danh ────────────────────────────────────────────────────────
    [HttpGet("check-in")]
    public async Task<ActionResult<ApiResponse<CheckInStatusDto>>> GetCheckInStatus(CancellationToken ct)
    {
        var result = await mediator.Send(new GetCheckInStatusQuery(CurrentUserId), ct);
        return Ok(ApiResponse<CheckInStatusDto>.Ok(result));
    }

    [HttpPost("check-in")]
    public async Task<ActionResult<ApiResponse<CheckInStatusDto>>> CheckIn(CancellationToken ct)
    {
        var result = await mediator.Send(new CheckInCommand(CurrentUserId), ct);
        return Ok(ApiResponse<CheckInStatusDto>.Ok(result));
    }

    // ── Vòng quay ────────────────────────────────────────────────────────
    /// <summary>Tất cả chương trình vòng quay đang chạy, kèm vé và giới hạn riêng từng chương trình.</summary>
    [HttpGet("spin")]
    public async Task<ActionResult<ApiResponse<List<SpinConfigDto>>>> GetSpinConfigs(CancellationToken ct)
    {
        var result = await mediator.Send(new GetSpinConfigQuery(CurrentUserId), ct);
        return Ok(ApiResponse<List<SpinConfigDto>>.Ok(result));
    }

    [HttpPost("spin/tickets")]
    public async Task<ActionResult<ApiResponse<int>>> ConvertPointsToTickets(
        [FromBody] ConvertTicketsRequest body, CancellationToken ct)
    {
        var result = await mediator.Send(
            new ConvertPointsToSpinTicketsCommand(CurrentUserId, body.ProgramId, body.Tickets), ct);
        return Ok(ApiResponse<int>.Ok(result));
    }

    [HttpPost("spin")]
    public async Task<ActionResult<ApiResponse<SpinResultDto>>> Spin(
        [FromBody] SpinRequest body, CancellationToken ct)
    {
        var result = await mediator.Send(
            new SpinCommand(CurrentUserId, body.ProgramId, body.ClientRequestId), ct);
        return Ok(ApiResponse<SpinResultDto>.Ok(result));
    }

    /// <summary>Lịch sử các lượt quay của khách, mới nhất trước.</summary>
    [HttpGet("spin/history")]
    public async Task<ActionResult<ApiResponse<PagedResult<SpinHistoryDto>>>> GetSpinHistory(
        [FromQuery] int page = 1,
        [FromQuery] int pageSize = 10,
        CancellationToken ct = default)
    {
        var result = await mediator.Send(new GetSpinHistoryQuery(CurrentUserId, page, pageSize), ct);
        return Ok(ApiResponse<PagedResult<SpinHistoryDto>>.Ok(result));
    }

    // ── Ví voucher ───────────────────────────────────────────────────────
    [HttpGet("vouchers")]
    public async Task<ActionResult<ApiResponse<PagedResult<UserVoucherDto>>>> GetVouchers(
        [FromQuery] int page = 1,
        [FromQuery] int pageSize = 20,
        CancellationToken ct = default)
    {
        var result = await mediator.Send(new GetMyVouchersQuery(CurrentUserId, page, pageSize), ct);
        return Ok(ApiResponse<PagedResult<UserVoucherDto>>.Ok(result));
    }

    // ── Hạng thành viên ──────────────────────────────────────────────────
    [HttpGet("membership")]
    public async Task<ActionResult<ApiResponse<MembershipStatusDto>>> GetMembership(CancellationToken ct)
    {
        var result = await mediator.Send(new GetMembershipStatusQuery(CurrentUserId), ct);
        return Ok(ApiResponse<MembershipStatusDto>.Ok(result));
    }
}
