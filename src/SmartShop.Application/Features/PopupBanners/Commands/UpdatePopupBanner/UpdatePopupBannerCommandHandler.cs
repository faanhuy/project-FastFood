using MediatR;
using SmartShop.Application.Interfaces;
using SmartShop.Domain.Common.Exceptions;
using SmartShop.Domain.Entities;
using SmartShop.Domain.Interfaces;

namespace SmartShop.Application.Features.PopupBanners.Commands.UpdatePopupBanner;

public class UpdatePopupBannerCommandHandler(
    IPopupBannerRepository repository,
    IUnitOfWork unitOfWork)
    : IRequestHandler<UpdatePopupBannerCommand, PopupBannerDto>
{
    public async Task<PopupBannerDto> Handle(
        UpdatePopupBannerCommand request, CancellationToken cancellationToken)
    {
        var popup = await repository.GetByIdAsync(request.Id, cancellationToken)
            ?? throw new NotFoundException(nameof(PopupBanner), request.Id);

        popup.Update(
            request.Title, request.ImageUrl, request.TargetUrl,
            request.StartsAt, request.EndsAt, request.DisplayOrder, request.Frequency);

        repository.Update(popup);
        await unitOfWork.SaveChangesAsync(cancellationToken);

        return PopupBannerDto.From(popup);
    }
}
