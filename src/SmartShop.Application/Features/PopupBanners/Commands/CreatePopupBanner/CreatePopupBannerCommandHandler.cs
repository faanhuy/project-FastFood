using MediatR;
using SmartShop.Application.Interfaces;
using SmartShop.Domain.Entities;
using SmartShop.Domain.Interfaces;

namespace SmartShop.Application.Features.PopupBanners.Commands.CreatePopupBanner;

public class CreatePopupBannerCommandHandler(
    IPopupBannerRepository repository,
    IUnitOfWork unitOfWork)
    : IRequestHandler<CreatePopupBannerCommand, PopupBannerDto>
{
    public async Task<PopupBannerDto> Handle(
        CreatePopupBannerCommand request, CancellationToken cancellationToken)
    {
        var popup = PopupBanner.Create(
            request.Title, request.ImageUrl, request.TargetUrl,
            request.StartsAt, request.EndsAt, request.DisplayOrder, request.Frequency);

        await repository.AddAsync(popup, cancellationToken);
        await unitOfWork.SaveChangesAsync(cancellationToken);

        return PopupBannerDto.From(popup);
    }
}
