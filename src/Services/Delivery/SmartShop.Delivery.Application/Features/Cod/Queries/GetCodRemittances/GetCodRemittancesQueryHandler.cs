using MediatR;
using SmartShop.Delivery.Application.Common.Models;
using SmartShop.Delivery.Domain.Interfaces;

namespace SmartShop.Delivery.Application.Features.Cod.Queries.GetCodRemittances;

public class GetCodRemittancesQueryHandler(ICodRemittanceRepository remittanceRepository)
    : IRequestHandler<GetCodRemittancesQuery, PagedResult<CodRemittanceDto>>
{
    private const int MaxPageSize = 100;

    public async Task<PagedResult<CodRemittanceDto>> Handle(
        GetCodRemittancesQuery request, CancellationToken ct)
    {
        var page = request.Page < 1 ? 1 : request.Page;
        var pageSize = Math.Clamp(request.PageSize, 1, MaxPageSize);
        var skip = (page - 1) * pageSize;

        var (items, totalCount) = await remittanceRepository.SearchAsync(
            request.Date, request.CourierId, skip, pageSize, ct);

        var dtos = items.Select(r => new CodRemittanceDto(
            r.Id,
            r.CourierId,
            r.Date,
            r.ExpectedAmount,
            r.RemittedAmount,
            r.Status.ToString(),
            r.ConfirmedAt)).ToList();

        return new PagedResult<CodRemittanceDto>(dtos, page, pageSize, totalCount);
    }
}
