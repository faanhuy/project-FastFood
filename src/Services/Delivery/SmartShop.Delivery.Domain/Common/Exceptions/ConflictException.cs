namespace SmartShop.Delivery.Domain.Common.Exceptions;

// Luôn dùng constructor 2-param với message key (error.delivery_*) — không có overload 1-param.
// Giữ đúng shape của Inventory để handler viết theo cùng một khuôn ở cả 2 service.
public class ConflictException : Exception
{
    public ConflictException(string messageKey, Dictionary<string, string>? parameters)
        : base(messageKey)
    {
        MessageKey = messageKey;
        Params = parameters;
    }

    public string? MessageKey { get; }
    public Dictionary<string, string>? Params { get; }
}
