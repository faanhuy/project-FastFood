using System.Text;
using System.Text.Json.Serialization;
using Microsoft.AspNetCore.Authentication.JwtBearer;
using Microsoft.EntityFrameworkCore;
using Microsoft.IdentityModel.Tokens;
using SmartShop.Delivery.API;
using SmartShop.Delivery.API.Endpoints;
using SmartShop.Delivery.API.Messaging;
using SmartShop.Delivery.API.Middleware;
using SmartShop.Delivery.Application;
using SmartShop.Delivery.Application.Common.Metrics;
using SmartShop.Delivery.Application.IntegrationEvents;
using SmartShop.Delivery.Infrastructure;
using SmartShop.Delivery.Infrastructure.Persistence;
using SmartShop.Shared.Messaging;

var builder = WebApplication.CreateBuilder(args);

// Client gửi enum dạng tên ("status": "PickedUp") thay vì số khó đọc.
builder.Services.ConfigureHttpJsonOptions(o =>
    o.SerializerOptions.Converters.Add(new JsonStringEnumConverter()));

builder.Services.AddDeliveryApplication();
builder.Services.AddDeliveryInfrastructure(builder.Configuration);
builder.Services.AddHostedService<CodRemittanceAggregationJob>();
builder.Services.AddHostedService<DispatchAutoAssignJob>();

// ── JWT: dùng chung issuer/audience/key với Core và Gateway ──────────────────
// Token do Core phát hành; Delivery chỉ validate chữ ký + thời hạn để biết user/role.
var jwtKey = builder.Configuration["Jwt:Key"];
if (string.IsNullOrWhiteSpace(jwtKey) || jwtKey.StartsWith("${"))
    throw new InvalidOperationException(
        "Jwt:Key chưa được cấu hình. Set env var Jwt__Key (prod) hoặc appsettings.Development.json (local).");

builder.Services.AddAuthentication(JwtBearerDefaults.AuthenticationScheme)
    .AddJwtBearer(options =>
    {
        options.TokenValidationParameters = new TokenValidationParameters
        {
            ValidateIssuer = true,
            ValidateAudience = true,
            ValidateLifetime = true,
            ValidateIssuerSigningKey = true,
            ValidIssuer = builder.Configuration["Jwt:Issuer"],
            ValidAudience = builder.Configuration["Jwt:Audience"],
            IssuerSigningKey = new SymmetricSecurityKey(Encoding.UTF8.GetBytes(jwtKey))
        };
    });

builder.Services.AddAuthorization(options =>
{
    options.AddPolicy("AdminOnly", p => p.RequireRole("Admin"));
    options.AddPolicy("CourierOnly", p => p.RequireRole("Courier"));
    options.AddPolicy("CourierOrAdmin", p => p.RequireRole("Courier", "Admin"));
});

// Handler dùng chung cho Kafka consumer và HTTP internal endpoint (fallback khi Kafka tắt).
builder.Services.AddScoped<OrderReadyForDeliveryEventHandler>();

// Chỉ nghe Kafka khi có cấu hình broker — không có thì service vẫn chạy độc lập (HTTP) như bình thường.
if (!string.IsNullOrWhiteSpace(builder.Configuration["Kafka:BootstrapServers"]))
{
    builder.Services.AddHostedService<OrderReadyForDeliveryConsumer>();

    // Outbox publisher cần producer Kafka để đẩy ShipmentStatusChanged ngược về Core/Notification.
    builder.Services.AddSingleton<IEventPublisher, KafkaEventPublisher>();
    builder.Services.AddHostedService<OutboxPublisher>();
}

var app = builder.Build();

app.UseMiddleware<ExceptionHandlingMiddleware>();
app.UseAuthentication();
app.UseAuthorization();

// Tự migrate mọi môi trường (giống Core/Inventory) để container mới lên là có schema ngay,
// không phải chạy tay `dotnet ef database update` khi deploy.
using (var scope = app.Services.CreateScope())
{
    var db = scope.ServiceProvider.GetRequiredService<DeliveryDbContext>();
    await db.Database.MigrateAsync();
}

app.MapGet("/health", async (DeliveryDbContext db) =>
    await db.Database.CanConnectAsync()
        ? Results.Ok(new { status = "Healthy", db = "ok" })
        : Results.StatusCode(503));

// Prometheus scrape (text format). In-memory counters, reset khi service restart.
app.MapGet("/metrics", (DeliveryMetrics metrics) =>
    Results.Text(metrics.ToPrometheusText(), "text/plain; version=0.0.4"));

// Nhóm endpoint theo nghiệp vụ; chi tiết nằm trong thư mục Endpoints/.
app.MapCourierEndpoints();
app.MapShipmentEndpoints();
app.MapCodEndpoints();
app.MapNotificationEndpoints();
app.MapOrderReadyForDeliveryEndpoints();

app.Run();
