using System.Globalization;
using System.Security.Claims;
using System.Text;
using System.Text.Json;
using System.Threading.RateLimiting;
using Microsoft.AspNetCore.Authentication.JwtBearer;
using Microsoft.AspNetCore.RateLimiting;
using Microsoft.IdentityModel.Tokens;

var builder = WebApplication.CreateBuilder(args);

var jwtKey = builder.Configuration["Jwt:Key"];
if (string.IsNullOrWhiteSpace(jwtKey) || jwtKey.StartsWith("${"))
    throw new InvalidOperationException(
        "Jwt:Key chưa được cấu hình. Set env var Jwt__Key (prod) hoặc appsettings.Development.json (local).");

builder.Services.AddReverseProxy()
    .LoadFromConfig(builder.Configuration.GetSection("ReverseProxy"));

// Origin được phép đọc response từ gateway (mirror Cors của Core).
var corsAllowedOrigins = (builder.Configuration["Cors:AllowedOrigins"] ?? "http://localhost:5173")
    .Split(',', StringSplitOptions.RemoveEmptyEntries | StringSplitOptions.TrimEntries);

// CORS chuẩn ở gateway: trả lời preflight (OPTIONS) và gắn header cho mọi route proxy,
// kể cả các service downstream không tự cấu hình CORS (vd delivery-service).
builder.Services.AddCors(options =>
{
    options.AddDefaultPolicy(policy => policy
        .WithOrigins(corsAllowedOrigins)
        .AllowAnyHeader()
        .AllowAnyMethod()
        .AllowCredentials());
});

builder.Services.AddAuthentication(JwtBearerDefaults.AuthenticationScheme)
    .AddJwtBearer(options =>
    {
        options.TokenValidationParameters = new TokenValidationParameters
        {
            ValidateIssuer = true,
            ValidateAudience = true,
            ValidateIssuerSigningKey = true,
            ValidateLifetime = true,
            ValidIssuer = builder.Configuration["Jwt:Issuer"],        // "SmartShop"
            ValidAudience = builder.Configuration["Jwt:Audience"],    // "SmartShopClients"
            IssuerSigningKey = new SymmetricSecurityKey(Encoding.UTF8.GetBytes(jwtKey))
        };
    });

builder.Services.AddAuthorization(options =>
{
    options.AddPolicy("authenticated", policy => policy.RequireAuthenticatedUser());
});

// Rate limit theo route — hạn mức cấu hình ở appsettings:RateLimiting.
var rateLimitSection = builder.Configuration.GetSection("RateLimiting");
var defaultWindowSeconds = rateLimitSection.GetValue("WindowSeconds", 60);
var defaultSegments = rateLimitSection.GetValue("SegmentsPerWindow", 6);

// Khóa phân vùng theo IP client.

static string ClientIp(HttpContext ctx)
{
    var forwarded = ctx.Request.Headers["X-Forwarded-For"].FirstOrDefault();
    if (!string.IsNullOrWhiteSpace(forwarded))
        return forwarded.Split(',')[0].Trim();
    return ctx.Connection.RemoteIpAddress?.ToString() ?? "unknown";
}

builder.Services.AddRateLimiter(options =>
{  
    foreach (var policy in rateLimitSection.GetSection("Policies").GetChildren())
    {
        var permitLimit = policy.GetValue("PermitLimit", 100);
        var windowSeconds = policy.GetValue("WindowSeconds", defaultWindowSeconds);
        var segments = policy.GetValue("SegmentsPerWindow", defaultSegments);
        var byUser = string.Equals(policy["By"], "user", StringComparison.OrdinalIgnoreCase);

        options.AddPolicy(policy.Key, ctx =>
        {
            var partitionKey = byUser
                ? (ctx.User.FindFirst(ClaimTypes.NameIdentifier)?.Value ?? ClientIp(ctx))
                : ClientIp(ctx);

            return RateLimitPartition.GetSlidingWindowLimiter(partitionKey, _ => new SlidingWindowRateLimiterOptions
            {
                PermitLimit = permitLimit,
                Window = TimeSpan.FromSeconds(windowSeconds),
                SegmentsPerWindow = segments,
                QueueProcessingOrder = QueueProcessingOrder.OldestFirst,
                QueueLimit = 0   // không xếp hàng — vượt hạn mức trả 429 ngay
            });
        });
    }

    options.RejectionStatusCode = StatusCodes.Status429TooManyRequests;

    // Message song ngữ dựa trên Accept-Language (gateway không có DB i18n như Core).
    options.OnRejected = async (context, token) =>
    {
        var http = context.HttpContext;
        http.Response.StatusCode = StatusCodes.Status429TooManyRequests;
        var retrySeconds = context.Lease.TryGetMetadata(MetadataName.RetryAfter, out var retryAfter)
            ? (int)Math.Ceiling(retryAfter.TotalSeconds)
            : Math.Max(1, defaultWindowSeconds / Math.Max(1, defaultSegments));
        http.Response.Headers.RetryAfter = retrySeconds.ToString(NumberFormatInfo.InvariantInfo);

        var lang = http.Request.Headers.AcceptLanguage.ToString();
        var isVietnamese = lang.Contains("vi", StringComparison.OrdinalIgnoreCase);
        var message = isVietnamese
            ? "Bạn thao tác quá nhanh. Vui lòng thử lại sau giây lát."
            : "Too many requests. Please slow down and try again shortly.";

        http.Response.ContentType = "application/json; charset=utf-8";
        var body = JsonSerializer.Serialize(new
        {
            success = false,
            data = (object?)null,
            message,
            errors = new[] { "error.rate_limit_exceeded" }
        });
        await http.Response.WriteAsync(body, token);
    };
});

var app = builder.Build();

// Phải đứng trước middleware tự gắn ACAO bên dưới và trước auth để xử lý preflight.
app.UseCors();

app.Use(async (ctx, next) =>
{
    var origin = ctx.Request.Headers.Origin.ToString();
    if (!string.IsNullOrEmpty(origin) &&
        corsAllowedOrigins.Contains(origin, StringComparer.OrdinalIgnoreCase))
    {
        ctx.Response.OnStarting(() =>
        {
            var headers = ctx.Response.Headers;
            if (!headers.ContainsKey("Access-Control-Allow-Origin"))
            {
                headers["Access-Control-Allow-Origin"] = origin;
                headers["Access-Control-Allow-Credentials"] = "true";
                headers.Append("Vary", "Origin");
            }
            return Task.CompletedTask;
        });
    }
    await next();
});

app.UseAuthentication();
app.UseAuthorization();
app.UseRateLimiter();

app.MapReverseProxy();

app.Run();
