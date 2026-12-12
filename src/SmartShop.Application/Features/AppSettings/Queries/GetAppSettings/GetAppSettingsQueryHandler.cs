using MediatR;
using SmartShop.Domain.Interfaces;

namespace SmartShop.Application.Features.AppSettings.Queries.GetAppSettings;

public class GetAppSettingsQueryHandler(IAppSettingRepository appSettingRepository)
    : IRequestHandler<GetAppSettingsQuery, List<AppSettingDto>>
{
    public async Task<List<AppSettingDto>> Handle(
        GetAppSettingsQuery request, CancellationToken cancellationToken)
    {
        var settings = await appSettingRepository.GetAllAsync(cancellationToken);
        return settings.Select(AppSettingDto.From).ToList();
    }
}
