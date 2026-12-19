using System.Text.Json;
using MediatR;
using SmartShop.Application.Common.Models;
using SmartShop.Application.Features.Loyalty.Dtos;
using SmartShop.Domain.Entities;
using SmartShop.Domain.Enums;
using SmartShop.Domain.Interfaces;

namespace SmartShop.Application.Features.Loyalty.Customer.Spin;

public record GetSpinHistoryQuery(Guid UserId, int Page = 1, int PageSize = 10)
    : IRequest<PagedResult<SpinHistoryDto>>;

public class GetSpinHistoryQueryHandler(
    IUserRewardRepository userRewardRepository,
    ILoyaltyProgramRepository programRepository)
    : IRequestHandler<GetSpinHistoryQuery, PagedResult<SpinHistoryDto>>
{
    public async Task<PagedResult<SpinHistoryDto>> Handle(
        GetSpinHistoryQuery request, CancellationToken ct)
    {
        var page = request.Page < 1 ? 1 : request.Page;
        var pageSize = Math.Clamp(request.PageSize, 1, 50);

        var (items, totalCount) = await userRewardRepository.GetSpinHistoryAsync(
            request.UserId, page, pageSize, ct);

        var programIds = items.Select(h => h.ProgramId).Distinct().ToList();
        var programNames = programIds.Count == 0
            ? []
            : await programRepository.GetSpinProgramNamesAsync(programIds, ct);

        var dtos = items.Select(history =>
        {
            // Snapshot là JSON của SpinResultDto tại thời điểm quay; bản ghi cũ có thể thiếu field.
            var snapshot = TryReadSnapshot(history.PrizeSnapshot);
            return new SpinHistoryDto(
                history.Id,
                history.ProgramId,
                programNames.GetValueOrDefault(history.ProgramId),
                snapshot?.Label ?? string.Empty,
                snapshot?.PrizeType ?? SpinPrizeType.None,
                snapshot?.Points ?? 0,
                snapshot?.SpinTickets ?? 0,
                snapshot?.VoucherCode,
                history.CostTickets,
                history.CreatedAt);
        }).ToList();

        return new PagedResult<SpinHistoryDto>(dtos, totalCount, page, pageSize);
    }

    private static SpinResultDto? TryReadSnapshot(string json)
    {
        try
        {
            return JsonSerializer.Deserialize<SpinResultDto>(json);
        }
        catch (JsonException)
        {
            return null;
        }
    }
}
