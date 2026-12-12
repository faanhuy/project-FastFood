using MediatR;
using SmartShop.Delivery.Application.Features.Cod.Queries.GetCodRemittances;

namespace SmartShop.Delivery.Application.Features.Cod.Commands.ConfirmCodRemittance;

/// <summary>Admin xác nhận đã nhận tiền nộp COD của tài xế.</summary>
public record ConfirmCodRemittanceCommand(
    Guid Id,
    decimal RemittedAmount,
    Guid AdminId) : IRequest<CodRemittanceDto>;

public record ConfirmCodRemittanceRequest(decimal RemittedAmount);
