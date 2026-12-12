using MediatR;
using SmartShop.Application.Common.Interfaces;
using SmartShop.Application.Common.Models;
using SmartShop.Application.Common.Utilities;

namespace SmartShop.Application.Features.Delivery.Commands.UploadDeliveryProof;

public class UploadDeliveryProofCommandHandler(IFileStorageService fileStorage)
    : IRequestHandler<UploadDeliveryProofCommand, UploadDeliveryProofResult>
{
    public async Task<UploadDeliveryProofResult> Handle(
        UploadDeliveryProofCommand request,
        CancellationToken cancellationToken)
    {
        var safeFileName = FileSecurityHelper.BuildStorageFileName(request.File.FileName);

        var url = await fileStorage.UploadAsync(
            request.File.OpenReadStream(),
            safeFileName,
            UploadCategory.DeliveryProof,
            cancellationToken
        );

        return new UploadDeliveryProofResult(url);
    }
}
