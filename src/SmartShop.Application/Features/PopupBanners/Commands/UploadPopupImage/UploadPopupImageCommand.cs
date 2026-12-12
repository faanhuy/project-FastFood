using MediatR;
using Microsoft.AspNetCore.Http;

namespace SmartShop.Application.Features.PopupBanners.Commands.UploadPopupImage;

public record UploadPopupImageCommand(IFormFile File) : IRequest<UploadPopupImageResult>;

public record UploadPopupImageResult(string Url);
