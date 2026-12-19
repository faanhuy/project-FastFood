using MediatR;
using Microsoft.AspNetCore.Http;

namespace SmartShop.Application.Features.Loyalty.Commands.UploadLoyaltyImage;

public record UploadLoyaltyImageCommand(IFormFile File) : IRequest<UploadLoyaltyImageResult>;

public record UploadLoyaltyImageResult(string Url);
