using FluentAssertions;
using Moq;
using SmartShop.Delivery.Application.Common.Interfaces;
using SmartShop.Delivery.Application.Features.Couriers.Commands.CreateCourier;
using SmartShop.Delivery.Application.Features.Couriers.Queries.GetCouriers;
using SmartShop.Delivery.Domain.Common.Exceptions;
using SmartShop.Delivery.Domain.Entities;
using SmartShop.Delivery.Domain.Interfaces;
using Xunit;

namespace SmartShop.Delivery.Tests.Features;

public class CourierTests
{
    private readonly Mock<ICourierRepository> _couriers = new();
    private readonly Mock<IUnitOfWork> _unitOfWork = new();

    private CreateCourierCommandHandler CreateHandler() =>
        new(_couriers.Object, _unitOfWork.Object);

    private GetCouriersQueryHandler GetHandler() => new(_couriers.Object);

    private static CreateCourierCommand ValidCommand(Guid? userId = null, Guid? storeId = null) =>
        new(userId ?? Guid.NewGuid(), new[] { storeId ?? Guid.NewGuid() }, "Nguyễn Văn A", "0901234567", "Wave Alpha");

    // ── CreateCourierCommandHandler ──────────────────────────────────────────

    [Fact]
    public async Task Create_Valid_AddsCourierAndSavesOnce()
    {
        var command = ValidCommand();
        Courier? added = null;
        _couriers
            .Setup(r => r.ExistsByUserIdAsync(command.UserId, It.IsAny<CancellationToken>()))
            .ReturnsAsync(false);
        _couriers
            .Setup(r => r.AddAsync(It.IsAny<Courier>(), It.IsAny<CancellationToken>()))
            .Callback<Courier, CancellationToken>((c, _) => added = c)
            .Returns(Task.CompletedTask);

        var dto = await CreateHandler().Handle(command, default);

        added.Should().NotBeNull();
        added!.UserId.Should().Be(command.UserId);
        added.StoreIds.Should().BeEquivalentTo(command.StoreIds);
        added.Name.Should().Be(command.Name);
        added.Phone.Should().Be(command.Phone);
        added.Vehicle.Should().Be(command.Vehicle);
        added.IsActive.Should().BeTrue();

        dto.Id.Should().Be(added.Id);
        dto.UserId.Should().Be(command.UserId);
        dto.StoreIds.Should().BeEquivalentTo(command.StoreIds);
        dto.Name.Should().Be(command.Name);
        dto.IsActive.Should().BeTrue();

        _unitOfWork.Verify(u => u.SaveChangesAsync(It.IsAny<CancellationToken>()), Times.Once());
    }

    [Fact]
    public async Task Create_DuplicateUserId_ThrowsConflictWithoutSaving()
    {
        var command = ValidCommand();
        _couriers
            .Setup(r => r.ExistsByUserIdAsync(command.UserId, It.IsAny<CancellationToken>()))
            .ReturnsAsync(true);

        var act = () => CreateHandler().Handle(command, default);

        var ex = await act.Should().ThrowAsync<ConflictException>();
        ex.Which.MessageKey.Should().Be("error.delivery_courier_already_exists");
        ex.Which.Params.Should().ContainKey("userId").WhoseValue.Should().Be(command.UserId.ToString());

        _couriers.Verify(r => r.AddAsync(It.IsAny<Courier>(), It.IsAny<CancellationToken>()), Times.Never());
        _unitOfWork.Verify(u => u.SaveChangesAsync(It.IsAny<CancellationToken>()), Times.Never());
    }

    [Fact]
    public void Create_EntityWithEmptyUserId_ThrowsArgumentException()
    {
        var act = () => Courier.Create(Guid.Empty, new[] { Guid.NewGuid() }, "Nguyễn Văn A", "0901234567", null);

        act.Should().Throw<ArgumentException>();
    }

    [Fact]
    public void Create_EntityWithBlankPhone_ThrowsArgumentException()
    {
        var act = () => Courier.Create(Guid.NewGuid(), new[] { Guid.NewGuid() }, "Nguyễn Văn A", " ", null);

        act.Should().Throw<ArgumentException>();
    }

    // ── GetCouriersQueryHandler ──────────────────────────────────────────────

    [Fact]
    public async Task Get_WithStoreId_ReturnsMappedListForThatStore()
    {
        var storeId = Guid.NewGuid();
        var couriers = new List<Courier>
        {
            Courier.Create(Guid.NewGuid(), new[] { storeId }, "Trần Văn B", "0901111111", "Wave"),
            Courier.Create(Guid.NewGuid(), new[] { storeId }, "Lê Văn C", "0902222222", null)
        };
        _couriers
            .Setup(r => r.GetByStoreAsync(storeId, It.IsAny<CancellationToken>()))
            .ReturnsAsync(couriers);

        var result = await GetHandler().Handle(new GetCouriersQuery(storeId), default);

        result.Should().HaveCount(2);
        result.Select(x => x.Id).Should().BeEquivalentTo(couriers.Select(c => c.Id));
        result.Should().OnlyContain(x => x.StoreIds.Contains(storeId));
        _couriers.Verify(r => r.GetByStoreAsync(storeId, It.IsAny<CancellationToken>()), Times.Once());
    }

    [Fact]
    public async Task Get_WithoutStoreId_QueriesAllAndReturnsAll()
    {
        var couriers = new List<Courier>
        {
            Courier.Create(Guid.NewGuid(), new[] { Guid.NewGuid() }, "Trần Văn B", "0901111111", "Wave"),
            Courier.Create(Guid.NewGuid(), new[] { Guid.NewGuid() }, "Lê Văn C", "0902222222", null)
        };
        _couriers
            .Setup(r => r.GetByStoreAsync(null, It.IsAny<CancellationToken>()))
            .ReturnsAsync(couriers);

        var result = await GetHandler().Handle(new GetCouriersQuery(null), default);

        result.Should().HaveCount(2);
        _couriers.Verify(r => r.GetByStoreAsync(null, It.IsAny<CancellationToken>()), Times.Once());
    }

    // ── CreateCourierCommandValidator ────────────────────────────────────────

    [Fact]
    public void Validator_EmptyStoreId_IsInvalid()
    {
        var command = ValidCommand(storeId: Guid.Empty);

        new CreateCourierCommandValidator().Validate(command).IsValid.Should().BeFalse();
    }

    [Fact]
    public void Validator_EmptyPhone_IsInvalid()
    {
        var command = new CreateCourierCommand(
            Guid.NewGuid(), new[] { Guid.NewGuid() }, "Nguyễn Văn A", "", null);

        new CreateCourierCommandValidator().Validate(command).IsValid.Should().BeFalse();
    }

    [Fact]
    public void Validator_ValidCommand_Passes()
    {
        new CreateCourierCommandValidator().Validate(ValidCommand()).IsValid.Should().BeTrue();
    }
}
