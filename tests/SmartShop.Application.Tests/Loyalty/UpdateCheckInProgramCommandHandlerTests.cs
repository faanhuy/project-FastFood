using FluentAssertions;
using Moq;
using SmartShop.Application.Features.Loyalty.Admin.CheckInPrograms;
using SmartShop.Application.Interfaces;
using SmartShop.Domain.Entities;
using SmartShop.Domain.Enums;
using SmartShop.Domain.Interfaces;
using Xunit;

namespace SmartShop.Application.Tests.Loyalty;

public class UpdateCheckInProgramCommandHandlerTests
{
    private readonly Mock<ILoyaltyProgramRepository> _repository = new();
    private readonly Mock<IUnitOfWork> _unitOfWork = new();

    private UpdateCheckInProgramCommandHandler CreateHandler()
        => new(_repository.Object, _unitOfWork.Object);

    private static CheckInProgram CreateProgramWithDayOne()
    {
        var program = CheckInProgram.Create(
            "Điểm danh", null,
            new DateTime(2026, 1, 1), new DateTime(2026, 12, 31),
            CheckInMissPolicy.KeepStreak, cycleDays: 7);

        program.ReplaceRewards([
            CheckInDayReward.Create(
                program.Id, 1, "Ngày 1", RewardType.Points, points: 100)
        ]);

        return program;
    }

    [Fact]
    public async Task Handle_AddsNewDayExplicitly_AndReusesExistingDay()
    {
        var program = CreateProgramWithDayOne();
        var existingReward = program.Rewards.Single();

        _repository
            .Setup(r => r.GetCheckInProgramByIdAsync(program.Id, It.IsAny<CancellationToken>()))
            .ReturnsAsync(program);
        _unitOfWork
            .Setup(u => u.SaveChangesAsync(It.IsAny<CancellationToken>()))
            .ReturnsAsync(1);

        var command = new UpdateCheckInProgramCommand(
            program.Id, "Điểm danh", null,
            new DateTime(2026, 1, 1), new DateTime(2026, 12, 31),
            CheckInMissPolicy.KeepStreak, 7, true,
            [
                new CheckInRewardInput(1, "Ngày 1 mới", RewardType.Points, Points: 200),
                new CheckInRewardInput(2, "Ngày 2", RewardType.SpinTicket, SpinTickets: 1)
            ]);

        await CreateHandler().Handle(command, default);

        // Mốc 1 được update tại chỗ (giữ Id), mốc 2 được Add tường minh.
        existingReward.Id.Should().Be(program.Rewards.Single(r => r.DayIndex == 1).Id);
        existingReward.Label.Should().Be("Ngày 1 mới");
        existingReward.Points.Should().Be(200);

        _repository.Verify(r => r.AddCheckInRewardsAsync(
            It.Is<IEnumerable<CheckInDayReward>>(items =>
                items.Count() == 1 && items.Single().DayIndex == 2),
            It.IsAny<CancellationToken>()), Times.Once);

        _repository.Verify(r => r.RemoveCheckInRewards(
            It.Is<IEnumerable<CheckInDayReward>>(items => !items.Any())), Times.Once);

        _unitOfWork.Verify(u => u.SaveChangesAsync(It.IsAny<CancellationToken>()), Times.Once);
    }

    [Fact]
    public async Task Handle_DuplicateDay_ThrowsConflict()
    {
        var program = CreateProgramWithDayOne();
        _repository
            .Setup(r => r.GetCheckInProgramByIdAsync(program.Id, It.IsAny<CancellationToken>()))
            .ReturnsAsync(program);

        var command = new UpdateCheckInProgramCommand(
            program.Id, "Điểm danh", null,
            new DateTime(2026, 1, 1), new DateTime(2026, 12, 31),
            CheckInMissPolicy.KeepStreak, 7, true,
            [
                new CheckInRewardInput(1, "A", RewardType.Points, Points: 10),
                new CheckInRewardInput(1, "B", RewardType.Points, Points: 20)
            ]);

        var act = () => CreateHandler().Handle(command, default);

        await act.Should().ThrowAsync<SmartShop.Domain.Common.Exceptions.ConflictException>();
        _unitOfWork.Verify(u => u.SaveChangesAsync(It.IsAny<CancellationToken>()), Times.Never);
    }
}
