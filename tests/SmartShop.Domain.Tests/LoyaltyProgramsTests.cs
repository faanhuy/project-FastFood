using FluentAssertions;
using SmartShop.Domain.Common.Exceptions;
using SmartShop.Domain.Entities;
using SmartShop.Domain.Enums;
using Xunit;

namespace SmartShop.Domain.Tests;

public class LoyaltyProgramsTests
{
    [Fact]
    public void MembershipProgram_ResolveTier_BySpendThresholds()
    {
        var program = MembershipProgram.Create("Hạng");
        program.ReplaceTiers([
            MembershipTier.Create(program.Id, "Vàng", 5000, 2),
            MembershipTier.Create(program.Id, "Đồng", 0, 0),
            MembershipTier.Create(program.Id, "Bạc", 1000, 1),
        ]);

        program.ResolveTier(0)!.Name.Should().Be("Đồng");
        program.ResolveTier(999)!.Name.Should().Be("Đồng");
        program.ResolveTier(2500)!.Name.Should().Be("Bạc");
        program.ResolveTier(50_000)!.Name.Should().Be("Vàng");
    }

    [Fact]
    public void SpinTicketLot_Consume_FifoAmountAndExpiry()
    {
        var now = new DateTime(2026, 12, 19, 10, 0, 0);
        var lot = SpinTicketLot.Create(
            Guid.NewGuid(), 3, SpinTicketSourceType.CheckIn, null, now.AddDays(1));

        lot.Consume(2, now).Should().Be(2);
        lot.Remaining.Should().Be(1);

        lot.Consume(5, now).Should().Be(1);
        lot.Remaining.Should().Be(0);

        var expired = SpinTicketLot.Create(
            Guid.NewGuid(), 2, SpinTicketSourceType.CheckIn, null, now.AddDays(-1));
        expired.Consume(1, now).Should().Be(0);
        expired.IsUsable(now).Should().BeFalse();
    }

    [Fact]
    public void SpinPrize_Consume_DecrementsAndThrowsWhenOutOfStock()
    {
        var prize = SpinPrize.Create(
            Guid.NewGuid(), "Quà", SpinPrizeType.Points, weight: 10, remainingQuantity: 1, points: 5);

        prize.Consume();
        prize.RemainingQuantity.Should().Be(0);
        prize.IsAvailable().Should().BeFalse();

        var act = () => prize.Consume();
        act.Should().Throw<ConflictException>();
    }

    [Fact]
    public void SpinProgram_GetAvailablePrizes_SkipsOutOfStock()
    {
        var program = SpinProgram.Create(
            "Quay", "Chúc mừng", null, null,
            DateTime.UtcNow, DateTime.UtcNow.AddDays(1), 100, 5, 3);

        var inStock = SpinPrize.Create(program.Id, "Còn", SpinPrizeType.Points, 10, remainingQuantity: 2, sortOrder: 2);
        var outOfStock = SpinPrize.Create(program.Id, "Hết", SpinPrizeType.Points, 10, remainingQuantity: 0, sortOrder: 1);
        program.ReplacePrizes([outOfStock, inStock]);

        program.GetAvailablePrizes().Should().ContainSingle().Which.Id.Should().Be(inStock.Id);
    }
}
