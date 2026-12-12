using MediatR;
using SmartShop.Delivery.Domain.Interfaces;

namespace SmartShop.Delivery.Application.Features.Shipments.Queries.GetDispatchSummary;

public class GetDispatchSummaryQueryHandler(IShipmentRepository shipmentRepository)
    : IRequestHandler<GetDispatchSummaryQuery, DispatchSummaryDto>
{
    private const int AlertLimit = 20;

    public async Task<DispatchSummaryDto> Handle(
        GetDispatchSummaryQuery request, CancellationToken ct)
    {
        var summary = await shipmentRepository.GetDispatchSummaryAsync(
            DateTime.UtcNow,
            request.SlaMinutes,
            request.NearDeadlineMinutes,
            request.StoreId,
            AlertLimit,
            ct);

        return new DispatchSummaryDto(
            summary.UnassignedCount,
            summary.NearDeadlineCount,
            summary.OverdueCount,
            summary.OldestWaitingMinutes,
            summary.Alerts
                .Select(a => new DispatchAlertDto(a.ShipmentId, a.Code, a.WaitingMinutes, a.Level))
                .ToList());
    }
}
