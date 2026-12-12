namespace SmartShop.Application.Features.Auth.Dtos;

/// <summary>
/// Đăng ký xong nhưng chưa cấp token: tài khoản phải xác thực email bằng OTP trước.
/// </summary>
public record RegisterPendingResponse(string Email, bool RequiresEmailVerification);
