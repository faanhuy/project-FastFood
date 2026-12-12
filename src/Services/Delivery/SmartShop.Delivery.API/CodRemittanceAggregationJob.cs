using SmartShop.Delivery.Application.Common.Services;

namespace SmartShop.Delivery.API;

/// <summary>
/// Job tổng hợp COD hằng ngày: chạy một lần lúc khởi động (cho ngày hôm qua) rồi lặp mỗi 6 giờ.
/// Idempotent nên chạy lại nhiều lần không sinh bản ghi trùng.
/// </summary>
public class CodRemittanceAggregationJob(
    IServiceScopeFactory scopeFactory,
    ILogger<CodRemittanceAggregationJob> logger) : BackgroundService
{
    private static readonly TimeSpan Interval = TimeSpan.FromHours(6);
    private static readonly TimeSpan StartupDelay = TimeSpan.FromSeconds(20);

    protected override async Task ExecuteAsync(CancellationToken stoppingToken)
    {
        // Chờ app migrate xong + service ổn định trước khi đụng DB.
        try { await Task.Delay(StartupDelay, stoppingToken); }
        catch (OperationCanceledException) { return; }

        while (!stoppingToken.IsCancellationRequested)
        {
            try
            {
                using var scope = scopeFactory.CreateScope();
                var aggregator = scope.ServiceProvider.GetRequiredService<CodRemittanceAggregator>();
                var yesterday = DateOnly.FromDateTime(DateTime.UtcNow.AddDays(-1));
                var changed = await aggregator.AggregateAsync(yesterday, stoppingToken);
                if (changed > 0)
                    logger.LogInformation(
                        "COD remittance aggregation for {Date} changed {Count} rows", yesterday, changed);
            }
            catch (OperationCanceledException) { break; }
            catch (Exception ex)
            {
                logger.LogError(ex, "COD remittance aggregation failed");
            }

            try { await Task.Delay(Interval, stoppingToken); }
            catch (OperationCanceledException) { break; }
        }
    }
}
