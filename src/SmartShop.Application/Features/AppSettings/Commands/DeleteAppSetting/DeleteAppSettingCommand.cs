using MediatR;

namespace SmartShop.Application.Features.AppSettings.Commands.DeleteAppSetting;

/// <summary>Xoá một khoá cấu hình. Không lỗi nếu key không tồn tại.</summary>
public record DeleteAppSettingCommand(string Key) : IRequest;
