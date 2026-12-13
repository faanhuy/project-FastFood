using System.Security.Claims;
using MediatR;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using SmartShop.Application.Common.Models;
using SmartShop.Application.Features.Auth.Commands.ChangePassword;
using SmartShop.Application.Features.Auth.Commands.ForgotPassword;
using SmartShop.Application.Features.Auth.Commands.GoogleLogin;
using SmartShop.Application.Features.Auth.Commands.Login;
using SmartShop.Application.Features.Auth.Commands.RefreshToken;
using SmartShop.Application.Features.Auth.Commands.Register;
using SmartShop.Application.Features.Auth.Commands.ResendEmailVerification;
using SmartShop.Application.Features.Auth.Commands.RevokeToken;
using SmartShop.Application.Features.Auth.Commands.VerifyEmail;
using SmartShop.Application.Features.Auth.Dtos;
using SmartShop.Domain.Common.Exceptions;

namespace SmartShop.WebAPI.Controllers;

public record ChangePasswordRequest(string CurrentPassword, string NewPassword);

public record GoogleLoginRequest(string IdToken);

public record RefreshRequest(string? RefreshToken);

/// <summary>
/// Auth endpoints. Refresh token luôn đi qua cookie HttpOnly; body chỉ còn access token + user info.
/// </summary>
[ApiController]
[Route("api/auth")]
public class AuthController(
    IMediator mediator,
    IConfiguration configuration) : ControllerBase
{
    private const string RefreshCookieName = "smartshop_refresh_token";

    [HttpPost("register")]
    public async Task<ActionResult<ApiResponse<RegisterPendingResponse>>> Register(
        [FromBody] RegisterCommand command, CancellationToken ct)
    {
        var result = await mediator.Send(command, ct);
        return CreatedAtAction(nameof(Register), ApiResponse<RegisterPendingResponse>.Ok(result));
    }

    [HttpPost("verify-email")]
    public async Task<ActionResult<ApiResponse<AuthResponse>>> VerifyEmail(
        [FromBody] VerifyEmailCommand command, CancellationToken ct)
    {
        var result = await mediator.Send(command, ct);
        SetRefreshCookie(result);
        return Ok(ApiResponse<AuthResponse>.Ok(result));
    }

    [HttpPost("resend-verification")]
    public async Task<ActionResult<ApiResponse<object?>>> ResendVerification(
        [FromBody] ResendEmailVerificationCommand command, CancellationToken ct)
    {
        await mediator.Send(command, ct);
        return Ok(ApiResponse.Ok("If the email exists, a verification code has been sent."));
    }

    [HttpPost("login")]
    public async Task<ActionResult<ApiResponse<AuthResponse>>> Login(
        [FromBody] LoginCommand command, CancellationToken ct)
    {
        var result = await mediator.Send(command, ct);
        SetRefreshCookie(result);
        return Ok(ApiResponse<AuthResponse>.Ok(result));
    }

    [HttpPost("google")]
    [AllowAnonymous]
    public async Task<ActionResult<ApiResponse<AuthResponse>>> GoogleLogin(
        [FromBody] GoogleLoginRequest request, CancellationToken ct)
    {
        // Thiếu ClientId thì Google luôn trả token invalid; báo rõ chưa cấu hình thay vì lỗi mơ hồ.
        if (!configuration.GetValue("GoogleAuth:Enabled", false) ||
            string.IsNullOrWhiteSpace(configuration["GoogleAuth:ClientId"]))
        {
            throw new ConflictException("error.google_login_not_configured", null);
        }

        var result = await mediator.Send(new GoogleLoginCommand(request.IdToken), ct);
        SetRefreshCookie(result);
        return CreatedAtAction(nameof(GoogleLogin), ApiResponse<AuthResponse>.Ok(result));
    }

    [HttpPost("refresh")]
    public async Task<ActionResult<ApiResponse<AuthResponse>>> Refresh(
        [FromBody] RefreshRequest? request, CancellationToken ct)
    {
        var refreshToken = Request.Cookies[RefreshCookieName] ?? request?.RefreshToken;
        if (string.IsNullOrWhiteSpace(refreshToken))
            return Unauthorized(ApiResponse<AuthResponse>.Fail("error.auth_refresh_token_invalid"));

        var result = await mediator.Send(new RefreshTokenCommand(refreshToken), ct);
        SetRefreshCookie(result);
        return Ok(ApiResponse<AuthResponse>.Ok(result));
    }

    [HttpPost("revoke")]
    public async Task<ActionResult<ApiResponse<object?>>> Revoke(
        [FromBody] RefreshRequest? request, CancellationToken ct)
    {
        var refreshToken = Request.Cookies[RefreshCookieName] ?? request?.RefreshToken;

        if (!string.IsNullOrWhiteSpace(refreshToken))
        {
            try
            {
                await mediator.Send(new RevokeTokenCommand(refreshToken), ct);
            }
            catch (UnauthorizedException)
            {
                // Token đã hết hạn/bị thu hồi: logout vẫn phải xoá cookie và trả thành công.
            }
        }

        DeleteRefreshCookie();
        return Ok(ApiResponse.Ok("Token revoked successfully."));
    }

    [Authorize]
    [HttpPost("change-password")]
    public async Task<ActionResult<ApiResponse<object?>>> ChangePassword(
        [FromBody] ChangePasswordRequest request, CancellationToken ct)
    {
        var userId = Guid.Parse(User.FindFirst(ClaimTypes.NameIdentifier)!.Value);
        await mediator.Send(new ChangePasswordCommand(userId, request.CurrentPassword, request.NewPassword), ct);
        return Ok(ApiResponse.Ok("Password changed successfully."));
    }

    [AllowAnonymous]
    [HttpPost("forgot-password")]
    public async Task<ActionResult<ApiResponse<object?>>> ForgotPassword(
        [FromBody] ForgotPasswordCommand command, CancellationToken ct)
    {
        await mediator.Send(command, ct);
        return Ok(ApiResponse.Ok("If the email exists, a reset email has been sent."));
    }

    private void SetRefreshCookie(AuthResponse auth)
    {
        Response.Cookies.Append(
            RefreshCookieName,
            auth.RefreshToken,
            BuildCookieOptions(auth.RefreshTokenExpiry));
    }

    private void DeleteRefreshCookie()
    {
        Response.Cookies.Delete(RefreshCookieName, BuildCookieOptions(null));
    }

    private CookieOptions BuildCookieOptions(DateTime? expiresAt)
    {
        var sameSite = (configuration["Auth:RefreshCookieSameSite"] ?? "Lax").ToLowerInvariant() switch
        {
            "none" => SameSiteMode.None,
            "strict" => SameSiteMode.Strict,
            _ => SameSiteMode.Lax
        };

        return new CookieOptions
        {
            HttpOnly = true,
            // Local Docker chạy HTTP → mặc định theo scheme; production sau TLS proxy đặt Auth:RefreshCookieSecure=true.
            Secure = configuration.GetValue("Auth:RefreshCookieSecure", Request.IsHttps),
            SameSite = sameSite,
            Path = "/api/auth",
            Expires = expiresAt.HasValue
                ? new DateTimeOffset(DateTime.SpecifyKind(expiresAt.Value, DateTimeKind.Utc))
                : null
        };
    }
}
