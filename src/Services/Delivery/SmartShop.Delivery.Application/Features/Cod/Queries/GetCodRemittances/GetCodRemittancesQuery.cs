using MediatR;
using SmartShop.Delivery.Application.Common.Models;

namespace SmartShop.Delivery.Application.Features.Cod.Queries.GetCodRemittances;

public record GetCodRemittancesQuery(
    DateOnly? Date,
    Guid? CourierId,
    int Page = 1,
    int PageSize = 20) : IRequest<PagedResult<CodRemittanceDto>>;

public record CodRemittanceDto(
    Guid Id,
    Guid CourierId,
    DateOnly Date,
    decimal ExpectedAmount,
    decimal RemittedAmount,
    string Status,
    DateTime? ConfirmedAt);
