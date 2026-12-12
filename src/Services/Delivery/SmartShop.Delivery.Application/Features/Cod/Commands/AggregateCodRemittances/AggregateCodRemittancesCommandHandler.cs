using MediatR;
using SmartShop.Delivery.Application.Common.Services;

namespace SmartShop.Delivery.Application.Features.Cod.Commands.AggregateCodRemittances;

public class AggregateCodRemittancesCommandHandler(CodRemittanceAggregator aggregator)
    : IRequestHandler<AggregateCodRemittancesCommand, int>
{
    public Task<int> Handle(AggregateCodRemittancesCommand request, CancellationToken ct)
        => aggregator.AggregateAsync(request.Date, ct);
}
