using MediatR;

namespace SmartShop.Application.Features.AppSettings.Queries.GetAppSettings;

/// <summary>Toàn bộ cấu hình runtime trong bảng AppSettings (admin).</summary>
public record GetAppSettingsQuery : IRequest<List<AppSettingDto>>;
