using FluentAssertions;
using SmartShop.Domain.Entities;
using Xunit;

namespace SmartShop.Domain.Tests;

public class LoyaltyAccountTests
{
    [Fact]
    public void RefundRedeemedPoints_RestoresBalanceWithoutTouchingLifetime()
    {
        var account = LoyaltyAccount.Create(Guid.NewGuid());
        account.EarnPoints(120m, Guid.NewGuid());
        var orderId = Guid.NewGuid();
        account.RedeemPoints(50m, orderId);

        var transaction = account.RefundRedeemedPoints(50m, orderId);

        account.TotalPoints.Should().Be(120m);
        // Điểm hoàn là điểm đã tích trước đó → không cộng lại điểm trọn đời/hạng.
        account.LifetimePoints.Should().Be(120m);
        account.Tier.Should().Be(account.CalculateTier());
        transaction.Type.Should().Be(PointTransactionType.Refund);
        transaction.Points.Should().Be(50m);
    }
}
