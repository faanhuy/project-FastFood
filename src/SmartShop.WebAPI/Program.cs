using Hangfire;
using Microsoft.AspNetCore.Authentication.JwtBearer;
using Microsoft.AspNetCore.HttpOverrides;
using Microsoft.EntityFrameworkCore;
using Microsoft.IdentityModel.Tokens;
using Microsoft.OpenApi.Models;
using Prometheus;
using SmartShop.Application;
using SmartShop.Application.Common.Interfaces;
using SmartShop.Application.Common.Models;
using SmartShop.Domain.Interfaces;
using SmartShop.Infrastructure;
using SmartShop.Infrastructure.BackgroundJobs;
using SmartShop.Infrastructure.Data;
using SmartShop.Infrastructure.Email;
using SmartShop.Infrastructure.Messaging;
using SmartShop.Infrastructure.Repositories;
using SmartShop.Infrastructure.Services;
using SmartShop.WebAPI.Filters;
using SmartShop.WebAPI.Hubs;
using SmartShop.WebAPI.Middleware;
using SmartShop.WebAPI.Models;
using SmartShop.Application.Features.Orders.Commands.ApplyShipmentStatus;
using SmartShop.Contracts.Events;
using SmartShop.WebAPI.Options;
using SmartShop.WebAPI.Services;
using System.Text;

var builder = WebApplication.CreateBuilder(args);

builder.Services.AddControllers()
    .AddJsonOptions(opts =>
        opts.JsonSerializerOptions.Converters.Add(new System.Text.Json.Serialization.JsonStringEnumConverter()));
builder.Services.AddEndpointsApiExplorer();

builder.Services.AddSwaggerGen(c =>
{
    c.SwaggerDoc("v1", new OpenApiInfo { Title = "FastFood API", Version = "v1" });
    c.CustomSchemaIds(GetSwaggerSchemaId);

    c.AddSecurityDefinition("Bearer", new OpenApiSecurityScheme
    {
        Name = "Authorization",
        Type = SecuritySchemeType.Http,
        Scheme = "bearer",
        BearerFormat = "JWT",
        In = ParameterLocation.Header,
        Description = "Nhập JWT token theo định dạng: Bearer {token}"
    });

    c.AddSecurityRequirement(new OpenApiSecurityRequirement
    {
        {
            new OpenApiSecurityScheme
            {
                Reference = new OpenApiReference { Type = ReferenceType.SecurityScheme, Id = "Bearer" }
            },
            []
        }
    });
});

builder.Services.Configure<RateLimitOptions>(builder.Configuration.GetSection("RateLimit"));
builder.Services.AddApplication();
builder.Services.AddInfrastructure(builder.Configuration);

// Core chỉ nghe Kafka khi có cấu hình broker (giống Inventory/Delivery) — không có thì API chạy độc lập bình thường.
if (!string.IsNullOrWhiteSpace(builder.Configuration["Kafka:BootstrapServers"]))
    builder.Services.AddHostedService<ShipmentStatusConsumer>();

// SignalR
builder.Services.AddSignalR();
builder.Services.AddSingleton<Microsoft.AspNetCore.SignalR.IUserIdProvider, SmartShop.WebAPI.Hubs.SubClaimUserIdProvider>();

// HTTP Context for CurrentUserService
builder.Services.AddHttpContextAccessor();

// Email, wishlist, notification & current-user/language services
builder.Services.AddScoped<IEmailService, EmailService>();
builder.Services.AddScoped<IWishlistRepository, WishlistRepository>();
builder.Services.AddScoped<INotificationRepository, NotificationRepository>();
builder.Services.AddScoped<ICurrentUserService, CurrentUserService>();
builder.Services.AddScoped<ICurrentLanguageService, CurrentLanguageService>();
builder.Services.AddScoped<INotificationHubService, NotificationHubService>();

// Google OAuth
builder.Services.AddHttpClient<IGoogleTokenValidator, GoogleTokenValidator>();

builder.Services.AddCors(options =>
{
    options.AddPolicy("AllowFrontend", policy =>
    {
        var allowedOrigins = builder.Configuration["Cors:AllowedOrigins"]?
            .Split(',', StringSplitOptions.RemoveEmptyEntries)
            .Select(o => o.Trim())
            .ToArray() ?? ["http://localhost:5173"];

        policy.WithOrigins(allowedOrigins)
              .AllowAnyHeader()
              .AllowAnyMethod()
              .AllowCredentials(); // required for SignalR
    });
});

// JWT SignalR — đọc access_token từ query string cho hub connections
var jwtKey = builder.Configuration["Jwt:Key"]!;
var jwtIssuer = builder.Configuration["Jwt:Issuer"];
var jwtAudience = builder.Configuration["Jwt:Audience"];

builder.Services.PostConfigure<JwtBearerOptions>(JwtBearerDefaults.AuthenticationScheme, options =>
{
    options.TokenValidationParameters = new TokenValidationParameters
    {
        ValidateIssuer = true,
        ValidateAudience = true,
        ValidateLifetime = true,
        ValidateIssuerSigningKey = true,
        ValidIssuer = jwtIssuer,
        ValidAudience = jwtAudience,
        IssuerSigningKey = new SymmetricSecurityKey(Encoding.UTF8.GetBytes(jwtKey))
    };
    options.Events = new JwtBearerEvents
    {
        OnMessageReceived = context =>
        {
            var accessToken = context.Request.Query["access_token"];
            var path = context.HttpContext.Request.Path;
            if (!string.IsNullOrEmpty(accessToken) && path.StartsWithSegments("/hubs"))
                context.Token = accessToken;
            return Task.CompletedTask;
        }
    };
});
builder.Services.Configure<ForwardedHeadersOptions>(options =>
{
    options.ForwardedHeaders = ForwardedHeaders.XForwardedFor | ForwardedHeaders.XForwardedProto;
    options.KnownNetworks.Clear();
    options.KnownProxies.Clear();
});
var app = builder.Build();

app.UseForwardedHeaders();
// Auto-migrate on startup in all environments
using (var scope = app.Services.CreateScope())
{
    var db = scope.ServiceProvider.GetRequiredService<ApplicationDbContext>();
    await db.Database.MigrateAsync();
}

if (app.Environment.IsDevelopment())
{
    app.UseSwagger();
    app.UseSwaggerUI(options =>
    {
        options.DocumentTitle = "FastFood API Docs";
        options.SwaggerEndpoint("/swagger/v1/swagger.json", "FastFood API v1");
    });

    app.UseHangfireDashboard("/hangfire");
}

// Seed dữ liệu mặc định (admin, catalog, địa lý, localization, AppSettings).
// Development luôn seed; Production/Render bật qua Seed__Enabled=true.
if (app.Environment.IsDevelopment() || builder.Configuration.GetValue("Seed:Enabled", false))
    await DbSeeder.SeedAsync(app.Services);

// Register Hangfire recurring jobs
// Uses IRecurringJobManager (DI) instead of the static RecurringJob API — the static API
// relies on JobStorage.Current, which in this app only gets initialized as a side effect of
// app.UseHangfireDashboard() inside the Development-only block above. In Production that
// block never runs, so JobStorage.Current stays uninitialized and the static call throws.
using (var scope = app.Services.CreateScope())
{
    var recurringJobManager = scope.ServiceProvider.GetRequiredService<IRecurringJobManager>();

    recurringJobManager.AddOrUpdate<FlashSaleExpiryJob>(
        "flash-sale-expiry",
        job => job.ExecuteAsync(),
        Cron.Minutely());

    recurringJobManager.AddOrUpdate<SmartShop.Infrastructure.BackgroundJobs.OrderArchiveJob>(
        "order-archive-daily",
        job => job.ExecuteAsync(),
        Cron.Daily());
}

app.UseCors("AllowFrontend");
app.UseStaticFiles(); // serve wwwroot/images/...
if (!app.Environment.IsDevelopment())
{
    app.UseHttpsRedirection();
}

// Metrics & Monitoring
app.UseMiddleware<MetricsAuthMiddleware>();
app.UseMiddleware<RequestLoggingMiddleware>();
app.UseHttpMetrics(); // prometheus-net

app.UseMiddleware<ExceptionHandlingMiddleware>();
app.UseMiddleware<RateLimitingMiddleware>();
app.UseAuthentication();
app.UseAuthorization();
app.MapControllers();
app.MapHub<OrderStatusHub>("/hubs/orders");
app.MapHub<SupportChatHub>("/hubs/support-chat");

// Endpoint nội bộ service-to-service (Notification Service → Core) để đẩy realtime qua SignalR.
// Không dùng JWT (caller không có token người dùng) — bảo vệ bằng header shared-secret, xem InternalApiKeyFilter.
// Best-effort: user offline thì Clients.User() là no-op, không throw.
app.MapPost("/api/internal/notify", async (
    InternalNotifyRequest request,
    INotificationHubService hubService,
    SmartShop.Domain.Interfaces.INotificationRepository notificationRepository,
    SmartShop.Application.Interfaces.IUnitOfWork unitOfWork,
    CancellationToken ct) =>
{
    if (request.UserId == Guid.Empty ||
        string.IsNullOrWhiteSpace(request.TitleKey) ||
        string.IsNullOrWhiteSpace(request.MessageKey))
    {
        return Results.BadRequest(ApiResponse<bool>.Fail("Missing required fields."));
    }

    var notification = SmartShop.Domain.Entities.Notification.Create(
        userId: request.UserId,
        titleKey: request.TitleKey,
        messageKey: request.MessageKey,
        paramsJson: request.ParamsJson,
        orderId: request.OrderId);

    await notificationRepository.AddAsync(notification, ct);
    await unitOfWork.SaveChangesAsync(ct);

    var payload = new
    {
        NotificationId = notification.Id,
        request.TitleKey,
        request.MessageKey,
        Params = request.ParamsJson,
        request.OrderId
    };

    await hubService.SendToUserAsync(request.UserId.ToString(), "OrderStatusUpdated", payload, ct);

    return Results.Ok(ApiResponse<bool>.Ok(true));
})
.AddEndpointFilter<InternalApiKeyFilter>()
.ExcludeFromDescription();

// HTTP fallback khi Kafka tắt: Delivery gọi trực tiếp để cập nhật trạng thái đơn theo shipment.
app.MapPost("/api/internal/shipment-status", async (
    ShipmentStatusChangedIntegrationEvent request,
    MediatR.IMediator mediator,
    CancellationToken ct) =>
{
    await mediator.Send(new ApplyShipmentStatusCommand(request), ct);
    return Results.Ok(ApiResponse<bool>.Ok(true));
})
.AddEndpointFilter<InternalApiKeyFilter>()
.ExcludeFromDescription();

// Prometheus metrics endpoint
app.MapMetrics("/metrics");

app.Run();

static string GetSwaggerSchemaId(Type type)
{
    if (!type.IsGenericType)
    {
        return (type.FullName ?? type.Name).Replace("+", ".");
    }

    var genericTypeName = type.GetGenericTypeDefinition().FullName
        ?? type.GetGenericTypeDefinition().Name;
    genericTypeName = genericTypeName.Split('`')[0].Replace("+", ".");

    var genericArgumentNames = string.Join("And", type.GetGenericArguments().Select(GetSwaggerSchemaId));
    return $"{genericTypeName}Of{genericArgumentNames}";
}
