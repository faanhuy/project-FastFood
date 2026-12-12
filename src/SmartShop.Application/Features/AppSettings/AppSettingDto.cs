using SmartShop.Domain.Entities;

namespace SmartShop.Application.Features.AppSettings;

public record AppSettingDto(
    string Key,
    string Value,
    string DataType,
    string? Description,
    DateTime UpdatedAt)
{
    public static AppSettingDto From(AppSetting setting) => new(
        setting.Key, setting.Value, setting.DataType, setting.Description, setting.UpdatedAt);
}
