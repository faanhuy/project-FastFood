using MediatR;
using SmartShop.Application.Common.Interfaces;
using SmartShop.Application.Common.Models;
using SmartShop.Application.Common.Utilities;

namespace SmartShop.Application.Features.Loyalty.Commands.UploadLoyaltyImage;

public class UploadLoyaltyImageCommandHandler(IFileStorageService fileStorage)
    : IRequestHandler<UploadLoyaltyImageCommand, UploadLoyaltyImageResult>
{
    public async Task<UploadLoyaltyImageResult> Handle(
        UploadLoyaltyImageCommand request, CancellationToken cancellationToken)
    {
        var safeFileName = FileSecurityHelper.BuildStorageFileName(request.File.FileName);

        var url = await fileStorage.UploadAsync(
            request.File.OpenReadStream(),
            safeFileName,
            UploadCategory.LoyaltyImage,
            cancellationToken);

        return new UploadLoyaltyImageResult(url);
    }
}
