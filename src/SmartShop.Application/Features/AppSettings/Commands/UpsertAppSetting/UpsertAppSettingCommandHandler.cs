using MediatR;
using SmartShop.Domain.Common.Exceptions;
using SmartShop.Domain.Entities;
using SmartShop.Domain.Interfaces;

namespace SmartShop.Application.Features.AppSettings.Commands.UpsertAppSetting;

public class UpsertAppSettingCommandHandler(IAppSettingRepository appSettingRepository)
    : IRequestHandler<UpsertAppSettingCommand, AppSettingDto>
{
    public async Task<AppSettingDto> Handle(
        UpsertAppSettingCommand request, CancellationToken cancellationToken)
    {
        var key = request.Key.Trim();
        await appSettingRepository.UpsertAsync(
            AppSetting.Create(key, request.Value, request.DataType, request.Description),
            cancellationToken);

        // Đọc lại để trả UpdatedAt thật (repo có thể chỉ cập nhật entity đã tồn tại).
        var saved = await appSettingRepository.GetAsync(key, cancellationToken)
            ?? throw new NotFoundException("AppSetting", key);

        return AppSettingDto.From(saved);
    }
}
