using MediatR;
using Microsoft.AspNetCore.Server.Kestrel.Core;
using Microsoft.EntityFrameworkCore;
using SmartShop.Inventory.API.Endpoints;
using SmartShop.Inventory.API.Interceptors;
using SmartShop.Inventory.API.Messaging;
using SmartShop.Inventory.API.Services;
using SmartShop.Inventory.Application;
using SmartShop.Inventory.Application.Features.Stock.Commands.ReleaseStock;
using SmartShop.Inventory.Application.Features.Stock.Queries.GetStockLevel;
using SmartShop.Inventory.Domain.Common.Exceptions;
using SmartShop.Inventory.Infrastructure;
using SmartShop.Inventory.Infrastructure.Persistence;
using SmartShop.Inventory.Infrastructure.Seeding;

var builder = WebApplication.CreateBuilder(args);

// Port 8080 (h2c) giữ cho Core gọi gRPC trong docker network local.
// Render đặt PORT và proxy chỉ nói HTTP/1.1 → mở thêm 1 endpoint Http1 trên đúng PORT đó cho REST bridge.
builder.WebHost.ConfigureKestrel(options =>
{
    var renderPort = builder.Configuration["PORT"];
    if (string.IsNullOrWhiteSpace(renderPort) || renderPort != "8080")
        options.ListenAnyIP(8080, o => o.Protocols = HttpProtocols.Http2);

    var httpPort = int.TryParse(renderPort, out var p) ? p : 8081;
    options.ListenAnyIP(httpPort, o => o.Protocols = HttpProtocols.Http1);
});

builder.Services.AddGrpc(options => options.Interceptors.Add<ExceptionInterceptor>());
builder.Services.AddGrpcReflection();
builder.Services.AddInventoryApplication();
builder.Services.AddInventoryInfrastructure(builder.Configuration);

// Chỉ nghe Kafka khi có cấu hình broker — không có thì service vẫn chạy độc lập (gRPC) như bình thường
if (!string.IsNullOrWhiteSpace(builder.Configuration["Kafka:BootstrapServers"]))
    builder.Services.AddHostedService<StockReleaseConsumer>();

var app = builder.Build();

// Tự migrate schema riêng của Inventory, rồi seed nếu bật cờ Seed:Enabled
using (var scope = app.Services.CreateScope())
{
    var db = scope.ServiceProvider.GetRequiredService<InventoryDbContext>();
    await db.Database.MigrateAsync();

    if (app.Configuration.GetValue<bool>("Seed:Enabled"))
        await scope.ServiceProvider.GetRequiredService<InventorySeeder>().SeedAsync();
    // không chạm deadline của Core. Cả hai lời gọi chỉ đọc: ReleaseStock cho order chưa từng tồn tại là no-op,
    // GetStockLevel cho sản phẩm không có thì NotFound (bỏ qua).
    var sender = scope.ServiceProvider.GetRequiredService<ISender>();
    try
    {
        await sender.Send(new ReleaseStockCommand(Guid.NewGuid()));

        try { await sender.Send(new GetStockLevelQuery(Guid.NewGuid(), Guid.NewGuid(), null)); }
        catch (NotFoundException) { /* mong đợi */ }
    }
    catch (Exception ex)
    {
        app.Logger.LogWarning(ex, "Inventory warm-up failed; the first request may be slow.");
    }
}

app.MapGrpcService<InventoryGrpcService>();
app.MapInternalStockEndpoints();

if (app.Configuration.GetValue<bool>("Grpc:EnableReflection"))
    app.MapGrpcReflectionService();

app.Run();
