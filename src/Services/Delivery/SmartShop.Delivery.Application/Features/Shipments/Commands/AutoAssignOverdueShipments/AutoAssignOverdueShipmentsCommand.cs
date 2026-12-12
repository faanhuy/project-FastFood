using MediatR;

namespace SmartShop.Delivery.Application.Features.Shipments.Commands.AutoAssignOverdueShipments;

/// <summary>
/// Job nền gán đơn chưa có tài xế đã quá SLA cho tài xế ít việc nhất.
/// Không tự huỷ đơn: không có tài xế phù hợp thì bỏ qua và để admin/khách xử lý.
/// </summary>
public record AutoAssignOverdueShipmentsCommand(
    int SlaMinutes,
    int MaxActivePerCourier,
    int BatchSize = 50
) : IRequest<AutoAssignResultDto>;

public record AutoAssignResultDto(int Assigned, int Skipped);
