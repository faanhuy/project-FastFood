using MediatR;
using SmartShop.Domain.Interfaces;

namespace SmartShop.Application.Features.AppSettings.Commands.DeleteAppSetting;

public class DeleteAppSettingCommandHandler(IAppSettingRepository appSettingRepository)
    : IRequestHandler<DeleteAppSettingCommand>
{
    public async Task Handle(DeleteAppSettingCommand request, CancellationToken cancellationToken)
        => await appSettingRepository.DeleteAsync(request.Key, cancellationToken);
}
