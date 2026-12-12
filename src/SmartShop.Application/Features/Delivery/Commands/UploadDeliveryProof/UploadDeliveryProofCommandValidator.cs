using FluentValidation;
using SmartShop.Application.Common.Models;
using SmartShop.Application.Common.Utilities;

namespace SmartShop.Application.Features.Delivery.Commands.UploadDeliveryProof;

public class UploadDeliveryProofCommandValidator : AbstractValidator<UploadDeliveryProofCommand>
{
    public UploadDeliveryProofCommandValidator()
    {
        var config = UploadCategoryConfigProvider.Get(UploadCategory.DeliveryProof);

        RuleFor(x => x.File)
            .NotNull().WithMessage("validation.file_required")
            .Must(f => f != null && f.Length > 0).WithMessage("validation.file_empty")
            .Must(f => f == null || f.Length <= config.MaxSizeBytes)
                .WithMessage($"Kích thước file không được vượt quá {config.MaxSizeBytes / (1024 * 1024)} MB.")
            .Must(f => f == null || FileSecurityHelper.ValidateMagicBytes(f.OpenReadStream(), config.AllowedMimeTypes))
                .WithMessage("validation.file_format_invalid");
    }
}
