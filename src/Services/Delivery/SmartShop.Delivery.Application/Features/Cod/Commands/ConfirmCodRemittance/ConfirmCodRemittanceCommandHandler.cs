using MediatR;
using SmartShop.Delivery.Application.Common.Interfaces;
using SmartShop.Delivery.Application.Features.Cod.Queries.GetCodRemittances;
using SmartShop.Delivery.Domain.Common.Exceptions;
using SmartShop.Delivery.Domain.Interfaces;

namespace SmartShop.Delivery.Application.Features.Cod.Commands.ConfirmCodRemittance;

public class ConfirmCodRemittanceCommandHandler(
    ICodRemittanceRepository remittanceRepository,
    IUnitOfWork unitOfWork)
    : IRequestHandler<ConfirmCodRemittanceCommand, CodRemittanceDto>
{
    public async Task<CodRemittanceDto> Handle(ConfirmCodRemittanceCommand request, CancellationToken ct)
    {
        var remittance = await remittanceRepository.GetByIdAsync(request.Id, ct)
            ?? throw new NotFoundException("CodRemittance", request.Id);

        remittance.Confirm(request.RemittedAmount, request.AdminId);
        await unitOfWork.SaveChangesAsync(ct);

        return new CodRemittanceDto(
            remittance.Id,
            remittance.CourierId,
            remittance.Date,
            remittance.ExpectedAmount,
            remittance.RemittedAmount,
            remittance.Status.ToString(),
            remittance.ConfirmedAt);
    }
}
