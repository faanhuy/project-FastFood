using MediatR;
using SmartShop.Application.Interfaces;
using SmartShop.Domain.Common.Exceptions;
using SmartShop.Domain.Entities;
using SmartShop.Domain.Interfaces;

namespace SmartShop.Application.Features.PopupBanners.Commands.DeletePopupBanner;

public class DeletePopupBannerCommandHandler(
    IPopupBannerRepository repository,
    IUnitOfWork unitOfWork)
    : IRequestHandler<DeletePopupBannerCommand, bool>
{
    public async Task<bool> Handle(
        DeletePopupBannerCommand request, CancellationToken cancellationToken)
    {
        var popup = await repository.GetByIdAsync(request.Id, cancellationToken)
            ?? throw new NotFoundException(nameof(PopupBanner), request.Id);

        repository.Remove(popup);
        await unitOfWork.SaveChangesAsync(cancellationToken);
        return true;
    }
}
