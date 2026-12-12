using MediatR;
using Microsoft.AspNetCore.Http;

namespace SmartShop.Application.Features.Delivery.Commands.UploadDeliveryProof;

public record UploadDeliveryProofCommand(IFormFile File) : IRequest<UploadDeliveryProofResult>;

public record UploadDeliveryProofResult(string Url);
