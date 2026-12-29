using FluentAssertions;
using SmartShop.Notification.Application.Common.Interfaces;
using SmartShop.Notification.Infrastructure.Email;
using Xunit;

namespace SmartShop.Application.Tests.Services;

public class NotificationEmailTemplateBuilderTests
{
    [Fact]
    public void OrderPlaced_EncodesUserAndProductValues()
    {
        var (_, html) = EmailTemplateBuilder.OrderPlaced(
            "<b>Hacker</b>",
            "ORD123",
            [new NotificationOrderItemInfo("<script>x</script>", 1, 1000m)],
            1000m);

        html.Should().Contain("&lt;b&gt;Hacker&lt;/b&gt;");
        html.Should().Contain("&lt;script&gt;x&lt;/script&gt;");
        html.Should().NotContain("<b>Hacker</b>");
        html.Should().NotContain("<script>x</script>");
    }

    [Fact]
    public void PaymentCompleted_EncodesMethod()
    {
        var (_, html) = EmailTemplateBuilder.PaymentCompleted("User", Guid.NewGuid(), 1000m, "<img src=x onerror=1>");

        html.Should().Contain("&lt;img src=x onerror=1&gt;");
        html.Should().NotContain("<img src=x onerror=1>");
    }

    [Fact]
    public void PaymentFailed_EncodesReason()
    {
        var (_, html) = EmailTemplateBuilder.PaymentFailed("User", Guid.NewGuid(), "<svg onload=alert(1)>");

        html.Should().Contain("&lt;svg onload=alert(1)&gt;");
        html.Should().NotContain("<svg onload=alert(1)>");
    }
}
