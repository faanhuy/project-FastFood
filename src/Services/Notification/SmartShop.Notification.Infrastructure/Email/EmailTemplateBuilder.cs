using System.Net;
using SmartShop.Notification.Application.Common.Interfaces;

namespace SmartShop.Notification.Infrastructure.Email;

public static class EmailTemplateBuilder
{
    private static string E(string? value) => WebUtility.HtmlEncode(value ?? string.Empty);

    public static (string Subject, string HtmlBody) OrderCancelled(string toName, Guid orderId)
    {
        var orderNumber = FormatOrderNumber(orderId);
        var subject = $"Đơn hàng #{orderNumber} đã bị hủy";
        var body = $"""
            <html><body style="font-family:Arial,sans-serif;color:#333;">
            <h2 style="color:#c62828;">SmartShop - Đơn hàng đã hủy</h2>
            <p>Xin chào <strong>{E(toName)}</strong>,</p>
            <p>Đơn hàng <strong>#{E(orderNumber)}</strong> của bạn đã được hủy thành công.</p>
            <p>Cảm ơn bạn đã sử dụng dịch vụ của SmartShop!</p>
            </body></html>
            """;
        return (subject, body);
    }

    public static (string Subject, string HtmlBody) OrderPlaced(
        string toName,
        string orderNumber,
        List<NotificationOrderItemInfo> items,
        decimal totalAmount)
    {
        var subject = $"Xác nhận đơn hàng #{orderNumber}";
        var itemRows = string.Join("\n", items.Select(i =>
            $"""
            <tr>
                <td style="padding:8px;border:1px solid #ddd;">{E(i.ProductName)}</td>
                <td style="padding:8px;border:1px solid #ddd;text-align:center;">{i.Quantity}</td>
                <td style="padding:8px;border:1px solid #ddd;text-align:right;">{i.UnitPrice:N0} ₫</td>
                <td style="padding:8px;border:1px solid #ddd;text-align:right;">{i.UnitPrice * i.Quantity:N0} ₫</td>
            </tr>
            """));

        var body = $"""
            <html><body style="font-family:Arial,sans-serif;color:#333;">
            <h2 style="color:#e53935;">SmartShop - Xác nhận đơn hàng</h2>
            <p>Xin chào <strong>{E(toName)}</strong>,</p>
            <p>Đơn hàng <strong>#{E(orderNumber)}</strong> của bạn đã được đặt thành công!</p>
            <table style="border-collapse:collapse;width:100%;margin:16px 0;">
                <thead>
                    <tr style="background:#f5f5f5;">
                        <th style="padding:8px;border:1px solid #ddd;text-align:left;">Sản phẩm</th>
                        <th style="padding:8px;border:1px solid #ddd;">Số lượng</th>
                        <th style="padding:8px;border:1px solid #ddd;">Đơn giá</th>
                        <th style="padding:8px;border:1px solid #ddd;">Thành tiền</th>
                    </tr>
                </thead>
                <tbody>
                    {itemRows}
                </tbody>
                <tfoot>
                    <tr>
                        <td colspan="3" style="padding:8px;border:1px solid #ddd;text-align:right;font-weight:bold;">Tổng cộng:</td>
                        <td style="padding:8px;border:1px solid #ddd;text-align:right;font-weight:bold;color:#e53935;">{totalAmount:N0} ₫</td>
                    </tr>
                </tfoot>
            </table>
            <p>Cảm ơn bạn đã mua hàng tại SmartShop!</p>
            </body></html>
            """;
        return (subject, body);
    }

    public static (string Subject, string HtmlBody) PaymentCompleted(string toName, Guid orderId, decimal amount, string method)
    {
        var orderNumber = FormatOrderNumber(orderId);
        var subject = $"Thanh toán đơn hàng #{orderNumber} thành công";
        var body = $"""
            <html><body style="font-family:Arial,sans-serif;color:#333;">
            <h2 style="color:#2e7d32;">SmartShop - Thanh toán thành công</h2>
            <p>Xin chào <strong>{E(toName)}</strong>,</p>
            <p>Đơn hàng <strong>#{E(orderNumber)}</strong> đã được thanh toán qua <strong>{E(method)}</strong>.</p>
            <p style="font-size:18px;font-weight:bold;color:#2e7d32;">Số tiền: {amount:N0} ₫</p>
            <p>Cảm ơn bạn đã mua hàng tại SmartShop!</p>
            </body></html>
            """;
        return (subject, body);
    }

    public static (string Subject, string HtmlBody) PaymentFailed(string toName, Guid orderId, string? reason)
    {
        var orderNumber = FormatOrderNumber(orderId);
        var subject = $"Thanh toán đơn hàng #{orderNumber} thất bại";
        var reasonHtml = string.IsNullOrWhiteSpace(reason)
            ? string.Empty
            : $"<p><strong>Lý do:</strong> {E(reason)}</p>";

        var body = $"""
            <html><body style="font-family:Arial,sans-serif;color:#333;">
            <h2 style="color:#c62828;">SmartShop - Thanh toán thất bại</h2>
            <p>Xin chào <strong>{E(toName)}</strong>,</p>
            <p>Thanh toán cho đơn hàng <strong>#{E(orderNumber)}</strong> của bạn không thành công.</p>
            {reasonHtml}
            <p>Bạn có thể thử thanh toán lại cho đơn hàng này.</p>
            </body></html>
            """;
        return (subject, body);
    }

    private static string FormatOrderNumber(Guid orderId) => orderId.ToString("N")[..8].ToUpper();
}
