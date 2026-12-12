namespace SmartShop.Delivery.Domain.Common.Exceptions;

// Giống ConflictException: luôn dùng message key (error.delivery_*) + params tùy chọn.
// Middleware map sang HTTP 403 để client phân biệt "không có quyền" với "dữ liệu không hợp lệ".
public class ForbiddenException : Exception
{
    public ForbiddenException(string messageKey, Dictionary<string, string>? parameters)
        : base(messageKey)
    {
        MessageKey = messageKey;
        Params = parameters;
    }

    public string? MessageKey { get; }
    public Dictionary<string, string>? Params { get; }
}
