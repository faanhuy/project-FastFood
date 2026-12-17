using FluentAssertions;
using Moq;
using SmartShop.Delivery.Application.Common.Interfaces;
using SmartShop.Delivery.Application.Features.Cod.Commands.ConfirmCodRemittance;
using SmartShop.Delivery.Domain.Common.Exceptions;
using SmartShop.Delivery.Domain.Entities;
using SmartShop.Delivery.Domain.Interfaces;
using Xunit;

namespace SmartShop.Delivery.Tests.Features;

public class ConfirmCodRemittanceCommandHandlerTests
{
    private readonly Mock<ICodRemittanceRepository> _remittances = new();
    private readonly Mock<IUnitOfWork> _unitOfWork = new();

    private ConfirmCodRemittanceCommandHandler CreateHandler() =>
        new(_remittances.Object, _unitOfWork.Object);

    [Fact]
    public async Task Confirm_Valid_SetsAmountAndStatusAndSaves()
    {
        var remittance = CodRemittance.Create(Guid.NewGuid(), new DateOnly(2026, 12, 14), 200_000m);
        var adminId = Guid.NewGuid();
        _remittances
            .Setup(r => r.GetByIdAsync(remittance.Id, It.IsAny<CancellationToken>()))
            .ReturnsAsync(remittance);

        var dto = await CreateHandler().Handle(
            new ConfirmCodRemittanceCommand(remittance.Id, 180_000m, adminId), default);

        dto.Status.Should().Be("Confirmed");
        dto.RemittedAmount.Should().Be(180_000m);
        dto.ConfirmedAt.Should().NotBeNull();
        remittance.ConfirmedBy.Should().Be(adminId);
        _unitOfWork.Verify(u => u.SaveChangesAsync(It.IsAny<CancellationToken>()), Times.Once());
    }

    [Fact]
    public async Task Confirm_NotFound_ThrowsNotFound()
    {
        _remittances
            .Setup(r => r.GetByIdAsync(It.IsAny<Guid>(), It.IsAny<CancellationToken>()))
            .ReturnsAsync((CodRemittance?)null);

        var act = () => CreateHandler().Handle(
            new ConfirmCodRemittanceCommand(Guid.NewGuid(), 100m, Guid.NewGuid()), default);

        await act.Should().ThrowAsync<NotFoundException>();
        _unitOfWork.Verify(u => u.SaveChangesAsync(It.IsAny<CancellationToken>()), Times.Never());
    }

    [Fact]
    public async Task Confirm_AlreadyConfirmed_ThrowsConflict()
    {
        var remittance = CodRemittance.Create(Guid.NewGuid(), new DateOnly(2026, 12, 14), 200_000m);
        remittance.Confirm(200_000m, Guid.NewGuid());
        _remittances
            .Setup(r => r.GetByIdAsync(remittance.Id, It.IsAny<CancellationToken>()))
            .ReturnsAsync(remittance);

        var act = () => CreateHandler().Handle(
            new ConfirmCodRemittanceCommand(remittance.Id, 200_000m, Guid.NewGuid()), default);

        var ex = await act.Should().ThrowAsync<ConflictException>();
        ex.Which.MessageKey.Should().Be("error.delivery_cod_remittance_confirmed");
        _unitOfWork.Verify(u => u.SaveChangesAsync(It.IsAny<CancellationToken>()), Times.Never());
    }
}
