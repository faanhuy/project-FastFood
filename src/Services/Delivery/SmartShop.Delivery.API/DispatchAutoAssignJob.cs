using MediatR;
using SmartShop.Delivery.Application.Features.Shipments.Commands.AutoAssignOverdueShipments;

namespace SmartShop.Delivery.API;

/// <summary>
/// Job điều phối: định kỳ gán đơn chưa có tài xế đã quá SLA cho tài xế ít việc nhất.
/// Mặc định TẮT (`Delivery:Dispatch:AutoAssignEnabled`); bật qua config khi vận hành sẵn sàng.
/// Không tự huỷ đơn khi không có tài xế.
/// </summary>
public class DispatchAutoAssignJob(
    IServiceScopeFactory scopeFactory,
    IConfiguration configuration,
    ILogger<DispatchAutoAssignJob> logger) : BackgroundService
{
    private static readonly TimeSpan StartupDelay = TimeSpan.FromSeconds(30);

    protected override async Task ExecuteAsync(CancellationToken stoppingToken)
    {
        try { await Task.Delay(StartupDelay, stoppingToken); }
        catch (OperationCanceledException) { return; }

        var interval = TimeSpan.FromMinutes(
            Math.Max(1, configuration.GetValue("Delivery:Dispatch:CheckIntervalMinutes", 5)));

        while (!stoppingToken.IsCancellationRequested)
        {
            try
            {
                if (configuration.GetValue("Delivery:Dispatch:AutoAssignEnabled", false))
                {
                    using var scope = scopeFactory.CreateScope();
                    var sender = scope.ServiceProvider.GetRequiredService<ISender>();

                    var sla = configuration.GetValue("Delivery:Dispatch:SlaMinutes", 30);
                    var max = configuration.GetValue(
                        "Delivery:Dispatch:MaxActiveShipmentsPerCourier", 5);

                    var result = await sender.Send(
                        new AutoAssignOverdueShipmentsCommand(sla, max), stoppingToken);

                    if (result.Assigned > 0 || result.Skipped > 0)
                        logger.LogInformation(
                            "Dispatch auto-assign: assigned {Assigned}, skipped {Skipped}",
                            result.Assigned, result.Skipped);
                }
            }
            catch (OperationCanceledException) { break; }
            catch (Exception ex)
            {
                logger.LogError(ex, "Dispatch auto-assign failed");
            }

            try { await Task.Delay(interval, stoppingToken); }
            catch (OperationCanceledException) { break; }
        }
    }
}
