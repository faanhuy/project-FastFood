using MediatR;

namespace SmartShop.Delivery.Application.Features.Cod.Commands.AggregateCodRemittances;

/// <summary>Chạy tay job tổng hợp (demo/đối soát lại một ngày). Trả số bản ghi thay đổi.</summary>
public record AggregateCodRemittancesCommand(DateOnly Date) : IRequest<int>;
