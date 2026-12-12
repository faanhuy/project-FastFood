using MediatR;
using SmartShop.Application.Common.Interfaces;
using SmartShop.Application.Common.Models;
using SmartShop.Application.Common.Utilities;

namespace SmartShop.Application.Features.PopupBanners.Commands.UploadPopupImage;

public class UploadPopupImageCommandHandler(IFileStorageService fileStorage)
    : IRequestHandler<UploadPopupImageCommand, UploadPopupImageResult>
{
    public async Task<UploadPopupImageResult> Handle(
        UploadPopupImageCommand request, CancellationToken cancellationToken)
    {
        var safeFileName = FileSecurityHelper.BuildStorageFileName(request.File.FileName);

        var url = await fileStorage.UploadAsync(
            request.File.OpenReadStream(),
            safeFileName,
            UploadCategory.PopupImage,
            cancellationToken);

        return new UploadPopupImageResult(url);
    }
}
