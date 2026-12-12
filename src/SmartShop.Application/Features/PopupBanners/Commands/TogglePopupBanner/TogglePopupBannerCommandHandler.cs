using MediatR;
using SmartShop.Application.Interfaces;
using SmartShop.Domain.Common.Exceptions;
using SmartShop.Domain.Entities;
using SmartShop.Domain.Interfaces;

namespace SmartShop.Application.Features.PopupBanners.Commands.TogglePopupBanner;

public class TogglePopupBannerCommandHandler(
    IPopupBannerRepository repository,
    IUnitOfWork unitOfWork)
    : IRequestHandler<TogglePopupBannerCommand, PopupBannerDto>
{
    public async Task<PopupBannerDto> Handle(
        TogglePopupBannerCommand request, CancellationToken cancellationToken)
    {
        var popup = await repository.GetByIdAsync(request.Id, cancellationToken)
            ?? throw new NotFoundException(nameof(PopupBanner), request.Id);

        if (popup.IsActive) popup.Deactivate();
        else popup.Activate();

        repository.Update(popup);
        await unitOfWork.SaveChangesAsync(cancellationToken);

        return PopupBannerDto.From(popup);
    }
}
