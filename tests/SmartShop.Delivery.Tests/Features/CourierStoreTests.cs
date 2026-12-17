using FluentAssertions;
using Moq;
using SmartShop.Delivery.Application.Common.Interfaces;
using SmartShop.Delivery.Application.Features.Couriers.Commands.UpdateCourierStores;
using SmartShop.Delivery.Domain.Common.Exceptions;
using SmartShop.Delivery.Domain.Entities;
using SmartShop.Delivery.Domain.Interfaces;
using Xunit;

namespace SmartShop.Delivery.Tests.Features;

/// <summary>1 tài xế phục vụ nhiều chi nhánh: domain + command cập nhật.</summary>
public class CourierStoreTests
{
    private readonly Mock<ICourierRepository> _couriers = new();
    private readonly Mock<IUnitOfWork> _unitOfWork = new();

    private UpdateCourierStoresCommandHandler CreateHandler() =>
        new(_couriers.Object, _unitOfWork.Object);

    [Fact]
    public void Create_MultipleStores_ServesAllAndDedups()
    {
        var storeA = Guid.NewGuid();
        var storeB = Guid.NewGuid();

        var courier = Courier.Create(
            Guid.NewGuid(), new[] { storeA, storeB, storeA }, "Nguyễn Văn A", "0901234567", null);

        courier.StoreIds.Should().BeEquivalentTo(new[] { storeA, storeB });
        courier.Serves(storeA).Should().BeTrue();
        courier.Serves(storeB).Should().BeTrue();
        courier.Serves(Guid.NewGuid()).Should().BeFalse();
    }

    [Fact]
    public void Create_NoStore_ThrowsArgumentException()
    {
        var act = () => Courier.Create(
            Guid.NewGuid(), Array.Empty<Guid>(), "Nguyễn Văn A", "0901234567", null);

        act.Should().Throw<ArgumentException>();
    }

    [Fact]
    public void ReplaceStores_ReplacesWholeSet()
    {
        var oldStore = Guid.NewGuid();
        var newStore = Guid.NewGuid();
        var courier = Courier.Create(
            Guid.NewGuid(), new[] { oldStore }, "Nguyễn Văn A", "0901234567", null);

        courier.ReplaceStores(new[] { newStore });

        courier.StoreIds.Should().BeEquivalentTo(new[] { newStore });
        courier.Serves(oldStore).Should().BeFalse();
    }

    [Fact]
    public async Task Update_Valid_ReplacesStoresAndSaves()
    {
        var courier = Courier.Create(
            Guid.NewGuid(), new[] { Guid.NewGuid() }, "Nguyễn Văn A", "0901234567", null);
        var newStores = new[] { Guid.NewGuid(), Guid.NewGuid() };
        _couriers
            .Setup(r => r.GetByIdAsync(courier.Id, It.IsAny<CancellationToken>()))
            .ReturnsAsync(courier);

        var dto = await CreateHandler().Handle(
            new UpdateCourierStoresCommand(courier.Id, newStores), default);

        dto.StoreIds.Should().BeEquivalentTo(newStores);
        courier.StoreIds.Should().BeEquivalentTo(newStores);
        _unitOfWork.Verify(u => u.SaveChangesAsync(It.IsAny<CancellationToken>()), Times.Once());
    }

    [Fact]
    public async Task Update_NotFound_ThrowsNotFoundException()
    {
        _couriers
            .Setup(r => r.GetByIdAsync(It.IsAny<Guid>(), It.IsAny<CancellationToken>()))
            .ReturnsAsync((Courier?)null);

        var act = () => CreateHandler().Handle(
            new UpdateCourierStoresCommand(Guid.NewGuid(), new[] { Guid.NewGuid() }), default);

        await act.Should().ThrowAsync<NotFoundException>();
        _unitOfWork.Verify(u => u.SaveChangesAsync(It.IsAny<CancellationToken>()), Times.Never());
    }

    [Fact]
    public void Validator_EmptyStores_IsInvalid()
    {
        var result = new UpdateCourierStoresCommandValidator()
            .Validate(new UpdateCourierStoresCommand(Guid.NewGuid(), Array.Empty<Guid>()));

        result.IsValid.Should().BeFalse();
    }
}
