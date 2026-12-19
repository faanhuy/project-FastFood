using MediatR;
using SmartShop.Application.Interfaces;
using SmartShop.Domain.Common.Exceptions;
using SmartShop.Domain.Entities;
using SmartShop.Domain.Interfaces;

namespace SmartShop.Application.Features.Loyalty.Admin.Settings;

public record LoyaltySettingDto(string Key, string Value, string DataType, string? Description)
{
    public static LoyaltySettingDto From(AppSetting setting)
        => new(setting.Key, setting.Value, setting.DataType, setting.Description);
}

/// <summary>Các key cấu hình loyalty được phép sửa từ màn hình riêng.</summary>
public static class LoyaltySettingKeys
{
    public const string VndPerPoint = "Loyalty:VndPerPoint";
    public const string TicketValidDays = "Loyalty:TicketValidDays";

    public static readonly IReadOnlyList<string> All = [VndPerPoint, TicketValidDays];

    public static readonly IReadOnlyDictionary<string, string> Descriptions = new Dictionary<string, string>
    {
        [VndPerPoint] = "Số VND cần chi để được 1 điểm thưởng",
        [TicketValidDays] = "Số ngày vé quay còn hạn sau khi được phát"
    };
}

public record GetLoyaltySettingsQuery : IRequest<List<LoyaltySettingDto>>;

public class GetLoyaltySettingsQueryHandler(IAppSettingRepository appSettingRepository)
    : IRequestHandler<GetLoyaltySettingsQuery, List<LoyaltySettingDto>>
{
    public async Task<List<LoyaltySettingDto>> Handle(GetLoyaltySettingsQuery request, CancellationToken ct)
    {
        var all = await appSettingRepository.GetAllAsync(ct);
        return all
            .Where(s => LoyaltySettingKeys.All.Contains(s.Key))
            .OrderBy(s => LoyaltySettingKeys.All.ToList().IndexOf(s.Key))
            .Select(LoyaltySettingDto.From)
            .ToList();
    }
}

public record UpdateLoyaltySettingCommand(string Key, string Value) : IRequest<LoyaltySettingDto>;

public class UpdateLoyaltySettingCommandHandler(
    IAppSettingRepository appSettingRepository,
    IUnitOfWork unitOfWork)
    : IRequestHandler<UpdateLoyaltySettingCommand, LoyaltySettingDto>
{
    public async Task<LoyaltySettingDto> Handle(UpdateLoyaltySettingCommand request, CancellationToken ct)
    {
        if (!LoyaltySettingKeys.All.Contains(request.Key))
            throw new ConflictException("error.loyalty_setting_invalid_key", null);

        if (!decimal.TryParse(request.Value, out var number) || number < 0)
            throw new ConflictException("error.loyalty_setting_invalid_value", null);

        var setting = await appSettingRepository.GetAsync(request.Key, ct);
        if (setting is null)
        {
            setting = AppSetting.Create(
                request.Key,
                request.Value,
                "number",
                LoyaltySettingKeys.Descriptions.GetValueOrDefault(request.Key));
        }
        else
        {
            setting.SetValue(request.Value);
        }

        await appSettingRepository.UpsertAsync(setting, ct);
        await unitOfWork.SaveChangesAsync(ct);
        return LoyaltySettingDto.From(setting);
    }
}
