using System.Security.Claims;

namespace SmartShop.Delivery.API.Endpoints;

public static class ClaimsPrincipalExtensions
{
    // Đọc Guid user từ claim sub/nameidentifier do JwtBearer map sẵn.
    public static Guid GetUserId(this ClaimsPrincipal user) =>
        Guid.Parse(user.FindFirstValue(ClaimTypes.NameIdentifier)!);
}
