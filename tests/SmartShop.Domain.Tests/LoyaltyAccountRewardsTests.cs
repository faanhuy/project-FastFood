using FluentAssertions;
using SmartShop.Domain.Common.Exceptions;
using SmartShop.Domain.Entities;
using Xunit;

namespace SmartShop.Domain.Tests;

public class LoyaltyAccountRewardsTests
{
    private static LoyaltyAccount CreateAccount() => LoyaltyAccount.Create(Guid.NewGuid());

    [Fact]
    public void EarnCheckInPoints_AddsBalanceAndLedgerEntry()
    {
        var account = CreateAccount();
        var checkInId = Guid.NewGuid();

        var transaction = account.EarnCheckInPoints(20, checkInId, "Ngày 1");

        account.TotalPoints.Should().Be(20);
        account.LifetimePoints.Should().Be(20);
        transaction.Type.Should().Be(PointTransactionType.CheckIn);
        transaction.SourceType.Should().Be("CheckIn");
        transaction.SourceId.Should().Be(checkInId);
        transaction.BalanceAfter.Should().Be(20);
    }

    [Fact]
    public void SpendPointsForSpinTickets_DeductsBalance()
    {
        var account = CreateAccount();
        account.EarnCheckInPoints(100, Guid.NewGuid());
        var lotId = Guid.NewGuid();

        var transaction = account.SpendPointsForSpinTickets(40, lotId, "Đổi vé");

        account.TotalPoints.Should().Be(60);
        transaction.Type.Should().Be(PointTransactionType.SpinTicketPurchase);
        transaction.SourceId.Should().Be(lotId);
        transaction.BalanceAfter.Should().Be(60);
    }

    [Fact]
    public void SpendPointsForSpinTickets_WhenInsufficient_Throws()
    {
        var account = CreateAccount();
        account.EarnCheckInPoints(10, Guid.NewGuid());

        var act = () => account.SpendPointsForSpinTickets(50, Guid.NewGuid());

        act.Should().Throw<ConflictException>();
    }

    [Fact]
    public void AddSpend_ThenReverse_NeverGoesNegative()
    {
        var account = CreateAccount();

        account.AddSpend(250_000);
        account.ReverseSpend(100_000);
        account.TotalSpend.Should().Be(150_000);

        account.ReverseSpend(500_000);
        account.TotalSpend.Should().Be(0);
    }
}
