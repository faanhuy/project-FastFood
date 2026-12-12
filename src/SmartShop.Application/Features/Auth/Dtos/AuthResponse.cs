using System.Text.Json.Serialization;

namespace SmartShop.Application.Features.Auth.Dtos;

/// <summary>
/// Access token + thông tin user trả cho client. Refresh token KHÔNG bao giờ nằm trong JSON:
/// nó được AuthController đặt vào cookie HttpOnly (xem AuthResponse.RefreshToken nội bộ).
/// </summary>
public record AuthResponse(
    string Token,
    [property: JsonIgnore] string RefreshToken,
    [property: JsonIgnore] DateTime RefreshTokenExpiry,
    string Email,
    string FirstName,
    string LastName,
    string Role
);
