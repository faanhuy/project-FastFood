using FluentValidation;
using MediatR;
using Microsoft.Extensions.DependencyInjection;
using SmartShop.Delivery.Application.Common.Behaviours;
using SmartShop.Delivery.Application.Common.Metrics;
using SmartShop.Delivery.Application.Common.Services;

namespace SmartShop.Delivery.Application;

public static class DependencyInjection
{
    public static IServiceCollection AddDeliveryApplication(this IServiceCollection services)
    {
        var assembly = typeof(DependencyInjection).Assembly;

        // Quét theo assembly nên handler/validator thêm ở SHIP-02 tự được đăng ký, không phải sửa file này.
        services.AddMediatR(cfg => cfg.RegisterServicesFromAssembly(assembly));
        services.AddValidatorsFromAssembly(assembly);
        services.AddTransient(typeof(IPipelineBehavior<,>), typeof(ValidationBehaviour<,>));

        // Recorder dùng chung cho mọi command đổi trạng thái shipment (ShipmentEvent + outbox).
        services.AddScoped<ShipmentStatusChangeRecorder>();
        services.AddScoped<ShipmentAssignmentService>();

        // Tổng hợp COD theo ngày (job định kỳ + endpoint chạy tay).
        services.AddScoped<CodRemittanceAggregator>();

        // Metrics in-memory xuất Prometheus text ở API.
        services.AddSingleton<DeliveryMetrics>();

        return services;
    }
}
