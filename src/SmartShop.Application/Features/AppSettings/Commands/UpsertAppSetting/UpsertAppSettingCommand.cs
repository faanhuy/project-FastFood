using MediatR;

namespace SmartShop.Application.Features.AppSettings.Commands.UpsertAppSetting;

/// <summary>Tạo mới hoặc cập nhật một khoá cấu hình theo Key.</summary>
public record UpsertAppSettingCommand(
    string Key,
    string Value,
    string DataType,
    string? Description) : IRequest<AppSettingDto>;
