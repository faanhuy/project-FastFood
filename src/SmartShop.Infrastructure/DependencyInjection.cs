using Hangfire;
using Hangfire.PostgreSql;
using Microsoft.AspNetCore.Authentication.JwtBearer;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.Logging;
using Microsoft.IdentityModel.Tokens;
using SmartShop.Application.Common.Interfaces;
using SmartShop.Application.Interfaces;
using SmartShop.Application.Services;
using SmartShop.Contracts.Grpc.Inventory;
using SmartShop.Domain.Interfaces;
using SmartShop.Infrastructure.Grpc;
using SmartShop.Infrastructure.Services;
using SmartShop.Infrastructure.BackgroundJobs;
using SmartShop.Infrastructure.Caching;
using SmartShop.Infrastructure.Data;
using SmartShop.Infrastructure.Data.Seeders;
using SmartShop.Infrastructure.Email;
using SmartShop.Infrastructure.HealthChecks;
using SmartShop.Infrastructure.Locking;
using SmartShop.Infrastructure.Messaging;
using SmartShop.Infrastructure.Payment;
using SmartShop.Infrastructure.RateLimit;
using SmartShop.Infrastructure.Repositories;
using SmartShop.Infrastructure.UnitOfWork;
using SmartShop.Shared.Messaging;
using StackExchange.Redis;
using System.Text;

namespace SmartShop.Infrastructure;

public static class DependencyInjection
{
    public static IServiceCollection AddInfrastructure(this IServiceCollection services, IConfiguration configuration)
    {
        var connectionString = configuration.GetConnectionString("DefaultConnection");

        services.AddDbContext<ApplicationDbContext>((serviceProvider, options) =>
        {
            var csb = new Npgsql.NpgsqlConnectionStringBuilder(connectionString)
            {
                // Giới hạn pool size để không vượt quá 15 kết nối đồng thời của Supabase Free pooler.
                MaxPoolSize = 3
            };
            options.UseNpgsql(csb.ConnectionString, b => b.MigrationsAssembly(typeof(ApplicationDbContext).Assembly.FullName));
        });

        services.AddMemoryCache();
        services.AddScoped<ILocalizationService, LocalizationService>();
        services.AddScoped<IUnitOfWork, UnitOfWork.UnitOfWork>();
        services.AddScoped<IProductRepository, ProductRepository>();
        services.AddScoped<IProductImageRepository, ProductImageRepository>();
        services.AddScoped<ICategoryRepository, CategoryRepository>();
        services.AddScoped<IUserRepository, UserRepository>();
        services.AddScoped<ICartRepository, CartRepository>();
        services.AddScoped<IOrderRepository, OrderRepository>();
        services.AddScoped<IOrderArchiveRepository, OrderArchiveRepository>();
        services.AddScoped<ICouponRepository, CouponRepository>();
        services.AddScoped<ICouponUsageRepository, CouponUsageRepository>();
        services.AddScoped<IJwtTokenService, JwtTokenService>();
        services.AddScoped<IPasswordHasher, BcryptPasswordHasher>();
        services.AddScoped<ITokenHasher, TokenHasher>();
        services.AddScoped<IProductEmbeddingRepository, ProductEmbeddingRepository>();
        services.AddScoped<IReviewRepository, ReviewRepository>();
        services.AddScoped<IReviewImageRepository, ReviewImageRepository>();
        services.AddScoped<IAppSettingRepository, AppSettingRepository>();
        services.AddScoped<IFaqDocumentRepository, FaqDocumentRepository>();
        services.AddScoped<IChatSessionRepository, ChatSessionRepository>();
        services.AddScoped<ISupportConversationRepository, SupportConversationRepository>();
        services.AddScoped<IChatbotService, ChatbotService>();
        services.AddScoped<IUserAddressRepository, UserAddressRepository>();
        services.AddScoped<IPaymentGateway, VNPayGateway>();
        services.AddScoped<IStoreRepository, StoreRepository>();
        services.AddScoped<IStoreInventoryRepository, StoreInventoryRepository>();
        services.AddScoped<IProductSizeRepository, ProductSizeRepository>();
        services.AddScoped<IStoreSizeInventoryRepository, StoreSizeInventoryRepository>();
        services.AddScoped<IProvinceRepository, ProvinceRepository>();
        services.AddScoped<IWardRepository, WardRepository>();
        services.AddScoped<IPriceCampaignRepository, PriceCampaignRepository>();
        services.AddScoped<ISizeRepository, SizeRepository>();
        services.AddScoped<IStockReceiptRepository, StockReceiptRepository>();
        services.AddScoped<IComboRepository, ComboRepository>();
        services.AddScoped<IComboPromotionRepository, ComboPromotionRepository>();
        services.AddScoped<IComboPromotionService, ComboPromotionService>();
        services.AddScoped<IReturnRequestRepository, ReturnRequestRepository>();
        services.AddScoped<IOrderStatusHistoryRepository, OrderStatusHistoryRepository>();
        services.AddScoped<IAuditLogRepository, AuditLogRepository>();
        services.AddScoped<IAuditLogService, AuditLogService>();
        services.AddScoped<IFlashSaleRepository, FlashSaleRepository>();
        services.AddScoped<IOrderFlashSaleUsageRepository, OrderFlashSaleUsageRepository>();
        services.AddScoped<ILoyaltyRepository, LoyaltyRepository>();
        services.AddScoped<ILoyaltyService, LoyaltyService>();
        services.AddScoped<ILoyaltyProgramRepository, LoyaltyProgramRepository>();
        services.AddScoped<IUserRewardRepository, UserRewardRepository>();
        services.AddScoped<IMembershipRepository, MembershipRepository>();
        services.AddScoped<IOrderStockRestorer, OrderStockRestorer>();
        services.AddScoped<IPopupBannerRepository, PopupBannerRepository>();
        services.AddScoped<IFeedbackRepository, FeedbackRepository>();

        // Kafka event backbone (Outbox pattern) — chỉ bật khi có broker; cloud free không chạy Kafka.
        services.AddScoped<IOutboxRepository, OutboxRepository>();
        services.AddScoped<IInboxMessageRepository, InboxMessageRepository>();
        if (!string.IsNullOrWhiteSpace(configuration["Kafka:BootstrapServers"]))
        {
            services.AddSingleton<IEventPublisher, KafkaEventPublisher>();
            services.AddHostedService<OutboxPublisherBackgroundService>();
        }
        else
        {
            services.AddSingleton<IEventPublisher, NoOpEventPublisher>();
        }

        // Inventory Service: gRPC h2c trong docker network local; REST bridge HTTPS/1.1 trên Render Free
        // (Render proxy hạ cấp HTTP/1.1 nên không chuyển được gRPC qua public URL).
        var inventoryUrl = configuration["Grpc:InventoryServiceUrl"]
            ?? throw new InvalidOperationException("Missing configuration 'Grpc:InventoryServiceUrl'.");
        var inventoryTransport = configuration.GetValue<string>("Grpc:InventoryTransport")
            ?? (inventoryUrl.StartsWith("https://", StringComparison.OrdinalIgnoreCase) ? "Http" : "Grpc");
        if (inventoryTransport.Equals("Http", StringComparison.OrdinalIgnoreCase))
        {
            var timeout = TimeSpan.FromSeconds(Math.Max(1, configuration.GetValue("Grpc:InventoryTimeoutSeconds", 60)));
            services.AddHttpClient("Inventory", client =>
            {
                client.BaseAddress = new Uri(inventoryUrl.TrimEnd('/') + "/");
                client.Timeout = timeout;
            });
            services.AddScoped<IInventoryClient, InventoryHttpClient>();
        }
        else
        {
            services.AddGrpcClient<InventoryGrpc.InventoryGrpcClient>(options => options.Address = new Uri(inventoryUrl));
            services.AddScoped<IInventoryClient, InventoryGrpcClient>();
        }

        // HTTP sync fallback đến Inventory khi Kafka tắt (cloud free).
        if (string.IsNullOrWhiteSpace(configuration["Kafka:BootstrapServers"]))
            services.AddScoped<IInventoryStockSyncService, InventoryStockSyncService>();
        else
            services.AddScoped<IInventoryStockSyncService, NoOpInventoryStockSyncService>();

        // HTTP sync fallback đến Notification khi Kafka tắt (cloud free).
        var notificationUrl = configuration["Notification:ServiceUrl"]
            ?? throw new InvalidOperationException("Missing configuration 'Notification:ServiceUrl'.");
        services.AddHttpClient("Notification", client =>
        {
            client.BaseAddress = new Uri(notificationUrl.TrimEnd('/') + "/");
            client.Timeout = TimeSpan.FromSeconds(Math.Max(1, configuration.GetValue("Notification:TimeoutSeconds", 60)));
        });
        if (string.IsNullOrWhiteSpace(configuration["Kafka:BootstrapServers"]))
            services.AddScoped<IOrderNotifyService, HttpOrderNotifyService>();
        else
            services.AddScoped<IOrderNotifyService, NoOpOrderNotifyService>();

        // HTTP sync fallback đến Delivery khi Kafka tắt (cloud free) để tạo vận đơn.
        var deliveryUrl = configuration["Delivery:ServiceUrl"]
            ?? throw new InvalidOperationException("Missing configuration 'Delivery:ServiceUrl'.");
        services.AddHttpClient("Delivery", client =>
        {
            client.BaseAddress = new Uri(deliveryUrl.TrimEnd('/') + "/");
            client.Timeout = TimeSpan.FromSeconds(Math.Max(1, configuration.GetValue("Delivery:TimeoutSeconds", 60)));
        });
        if (string.IsNullOrWhiteSpace(configuration["Kafka:BootstrapServers"]))
            services.AddScoped<IDeliveryDispatchService, HttpDeliveryDispatchService>();
        else
            services.AddScoped<IDeliveryDispatchService, NoOpDeliveryDispatchService>();

        // Distributed lock chống oversell. Cùng điều kiện bật Redis như cache/rate-limit:
        // Redis tắt bằng config (dev) → lock in-process (đủ cho 1 instance). Redis đã bật mà chết lúc chạy →
        // RedisDistributedLock ném ServiceUnavailableException (từ chối order), KHÔNG fallback im lặng sang in-memory.
        services.AddSingleton<IDistributedLock>(serviceProvider =>
        {
            var loggerFactory = serviceProvider.GetRequiredService<ILoggerFactory>();
            var logger = loggerFactory.CreateLogger("DistributedLockRegistration");
            var cacheEnabled = configuration.GetValue("Cache:Enabled", true);
            var cacheProvider = configuration.GetValue<string>("Cache:Provider") ?? "Redis";

            if (!cacheEnabled || !cacheProvider.Equals("Redis", StringComparison.OrdinalIgnoreCase))
            {
                logger.LogWarning("Distributed lock: Redis disabled, using InMemoryDistributedLock (single instance only).");
                return new InMemoryDistributedLock();
            }

            var redisConfig = ConfigurationOptions.Parse(configuration.GetConnectionString("Redis") ?? "localhost:6379");
            redisConfig.AbortOnConnectFail = false;

            logger.LogInformation("Distributed lock: using Redis.");
            return new RedisDistributedLock(
                ConnectionMultiplexer.Connect(redisConfig),
                loggerFactory.CreateLogger<RedisDistributedLock>());
        });

        services.AddScoped<IDataSeeder, LocalizationSeeder>();
        services.AddScoped<IDataSeeder, AppSettingsSeeder>();
        services.AddScoped<IDataSeeder, AdminUserSeeder>();
        services.AddScoped<IDataSeeder, FaqDocumentSeeder>();

        services.AddScoped<IDataSeeder, GeographySeeder>();

        // Background jobs
        services.AddScoped<OrderArchiveJob>();

        // AI — chọn provider qua config "AI:Provider" (Groq | Gemini), mặc định Groq
        // Groq: free 500K tokens/day, gpt-oss-120b, nhanh, hiểu tiếng Việt tốt
        // Gemini: free 1M tokens/day, gemini-2.0-flash-lite, hiểu tiếng Việt tốt nhất
        var aiProvider = configuration.GetValue<string>("AI:Provider") ?? "Groq";
        services.AddHttpClient("Groq");
        services.AddHttpClient("Gemini");
        services.AddHttpClient("Email");
        if (aiProvider.Equals("Gemini", StringComparison.OrdinalIgnoreCase))
            services.AddSingleton<ISemanticKernelService, GeminiAIService>();
        else
            services.AddSingleton<ISemanticKernelService, GroqAIService>();
        services.AddHostedService<EmbeddingBackgroundService>();

        // Cache registration with graceful fallback when Redis is unavailable.
        services.AddSingleton<ICacheService>(serviceProvider =>
        {
            var logger = serviceProvider.GetRequiredService<ILoggerFactory>().CreateLogger("CacheRegistration");
            var cacheEnabled = configuration.GetValue("Cache:Enabled", true);
            var cacheProvider = configuration.GetValue<string>("Cache:Provider") ?? "Redis";

            if (!cacheEnabled || cacheProvider.Equals("None", StringComparison.OrdinalIgnoreCase))
            {
                logger.LogWarning("Cache disabled. Using NoOpCacheService.");
                return new NoOpCacheService();
            }

            if (!cacheProvider.Equals("Redis", StringComparison.OrdinalIgnoreCase))
            {
                logger.LogWarning("Unknown cache provider '{Provider}'. Falling back to NoOpCacheService.", cacheProvider);
                return new NoOpCacheService();
            }

            try
            {
                var redisConnection = configuration.GetConnectionString("Redis") ?? "localhost:6379";
                var redisConfig = ConfigurationOptions.Parse(redisConnection);
                redisConfig.AbortOnConnectFail = false;

                var multiplexer = ConnectionMultiplexer.Connect(redisConfig);
                logger.LogInformation("Cache provider Redis connected successfully.");
                return new RedisCacheService(multiplexer);
            }
            catch (Exception ex)
            {
                logger.LogWarning(ex, "Redis unavailable. Falling back to NoOpCacheService.");
                return new NoOpCacheService();
            }
        });

        // Rate limit store registration — reuses same Redis connection as cache, falls back to in-memory.
        services.AddSingleton<IRateLimitStore>(serviceProvider =>
        {
            var logger = serviceProvider.GetRequiredService<ILoggerFactory>().CreateLogger("RateLimitRegistration");
            var cacheEnabled = configuration.GetValue("Cache:Enabled", true);
            var cacheProvider = configuration.GetValue<string>("Cache:Provider") ?? "Redis";

            if (cacheEnabled && cacheProvider.Equals("Redis", StringComparison.OrdinalIgnoreCase))
            {
                try
                {
                    var redisConnection = configuration.GetConnectionString("Redis") ?? "localhost:6379";
                    var redisConfig = ConfigurationOptions.Parse(redisConnection);
                    redisConfig.AbortOnConnectFail = false;

                    var multiplexer = ConnectionMultiplexer.Connect(redisConfig);
                    var rlLogger = serviceProvider.GetRequiredService<ILoggerFactory>()
                        .CreateLogger<RedisRateLimitStore>();
                    logger.LogInformation("Rate limit store: using Redis.");
                    return new RedisRateLimitStore(multiplexer, rlLogger);
                }
                catch (Exception ex)
                {
                    logger.LogWarning(ex, "Redis unavailable for rate limiting. Falling back to InMemoryRateLimitStore.");
                }
            }

            logger.LogWarning("Rate limit store: using InMemoryRateLimitStore.");
            return new InMemoryRateLimitStore();
        });

        // File Storage — Local (dev) hoặc S3-compatible cloud (Cloudflare R2 / Supabase Storage)
        var storageProvider = configuration.GetValue<string>("FileStorage:Provider") ?? "Local";
        if (storageProvider.Equals("R2", StringComparison.OrdinalIgnoreCase) ||
            storageProvider.Equals("S3", StringComparison.OrdinalIgnoreCase))
            services.AddScoped<IFileStorageService, S3FileStorageService>();
        else
            services.AddScoped<IFileStorageService, LocalFileStorageService>();

        services.AddAuthentication(JwtBearerDefaults.AuthenticationScheme)
            .AddJwtBearer(options =>
            {
                options.TokenValidationParameters = new TokenValidationParameters
                {
                    ValidateIssuer = true,
                    ValidateAudience = true,
                    ValidateLifetime = true,
                    ValidateIssuerSigningKey = true,
                    ValidIssuer = configuration["Jwt:Issuer"],
                    ValidAudience = configuration["Jwt:Audience"],
                    IssuerSigningKey = new SymmetricSecurityKey(
                        Encoding.UTF8.GetBytes(configuration["Jwt:Key"]!))
                };
            });

        // Hangfire background jobs
        var sqlConnectionString = configuration.GetConnectionString("DefaultConnection")!;
        services.AddHangfire(config => config
            .SetDataCompatibilityLevel(CompatibilityLevel.Version_180)
            .UseSimpleAssemblyNameTypeSerializer()
            .UseRecommendedSerializerSettings()
            .UsePostgreSqlStorage(options => options.UseNpgsqlConnection(sqlConnectionString)));
        services.AddHangfireServer();
        services.AddScoped<IEmailJobService, HangfireEmailJobService>();
        services.AddScoped<FlashSaleExpiryJob>();

        // Health checks — Redis chỉ được check khi bật (Render Free chạy 1 instance, tắt Redis)
        var healthChecks = services.AddHealthChecks()
            .AddCheck<DatabaseHealthCheck>("database")
            .AddCheck<HangfireHealthCheck>("hangfire");
        if (configuration.GetValue("Cache:Enabled", true))
            healthChecks.AddCheck<RedisHealthCheck>("redis");

        return services;
    }
}
