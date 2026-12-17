using FluentAssertions;
using Moq;
using SmartShop.Delivery.Application.Common.Interfaces;
using SmartShop.Delivery.Application.Common.Services;
using SmartShop.Delivery.Domain.Entities;
using SmartShop.Delivery.Domain.Interfaces;
using SmartShop.Delivery.Domain.Models;
using Xunit;

namespace SmartShop.Delivery.Tests.Features;

public class CodRemittanceAggregatorTests
{
    private readonly Mock<IShipmentRepository> _shipments = new();
    private readonly Mock<ICodRemittanceRepository> _remittances = new();
    private readonly Mock<IUnitOfWork> _unitOfWork = new();

    private CodRemittanceAggregator CreateAggregator() =>
        new(_shipments.Object, _remittances.Object, _unitOfWork.Object);

    private void SetupCollected(params CodCollectedByCourier[] rows) =>
        _shipments
            .Setup(r => r.GetCodCollectedByCourierAsync(It.IsAny<DateOnly>(), It.IsAny<CancellationToken>()))
            .ReturnsAsync(rows.ToList());

    [Fact]
    public async Task Aggregate_NoExistingRow_CreatesAndSaves()
    {
        var courierId = Guid.NewGuid();
        SetupCollected(new CodCollectedByCourier(courierId, 200_000m));
        _remittances
            .Setup(r => r.GetAsync(courierId, It.IsAny<DateOnly>(), It.IsAny<CancellationToken>()))
            .ReturnsAsync((CodRemittance?)null);

        var changed = await CreateAggregator().AggregateAsync(new DateOnly(2026, 12, 14));

        changed.Should().Be(1);
        _remittances.Verify(
            r => r.AddAsync(
                It.Is<CodRemittance>(x => x.CourierId == courierId && x.ExpectedAmount == 200_000m),
                It.IsAny<CancellationToken>()),
            Times.Once);
        _unitOfWork.Verify(u => u.SaveChangesAsync(It.IsAny<CancellationToken>()), Times.Once());
    }

    [Fact]
    public async Task Aggregate_ExistingPending_UpdatesExpectedAmount()
    {
        var courierId = Guid.NewGuid();
        var date = new DateOnly(2026, 12, 14);
        var existing = CodRemittance.Create(courierId, date, 100_000m);
        SetupCollected(new CodCollectedByCourier(courierId, 150_000m));
        _remittances
            .Setup(r => r.GetAsync(courierId, date, It.IsAny<CancellationToken>()))
            .ReturnsAsync(existing);

        var changed = await CreateAggregator().AggregateAsync(date);

        changed.Should().Be(1);
        existing.ExpectedAmount.Should().Be(150_000m);
        _remittances.Verify(
            r => r.AddAsync(It.IsAny<CodRemittance>(), It.IsAny<CancellationToken>()), Times.Never);
        _unitOfWork.Verify(u => u.SaveChangesAsync(It.IsAny<CancellationToken>()), Times.Once());
    }

    [Fact]
    public async Task Aggregate_ExistingConfirmed_DoesNotUpdateOrSave()
    {
        var courierId = Guid.NewGuid();
        var date = new DateOnly(2026, 12, 14);
        var existing = CodRemittance.Create(courierId, date, 100_000m);
        existing.Confirm(100_000m, Guid.NewGuid());
        SetupCollected(new CodCollectedByCourier(courierId, 150_000m));
        _remittances
            .Setup(r => r.GetAsync(courierId, date, It.IsAny<CancellationToken>()))
            .ReturnsAsync(existing);

        var changed = await CreateAggregator().AggregateAsync(date);

        changed.Should().Be(0);
        existing.ExpectedAmount.Should().Be(100_000m);
        _unitOfWork.Verify(u => u.SaveChangesAsync(It.IsAny<CancellationToken>()), Times.Never());
    }

    [Fact]
    public async Task Aggregate_NoCollectedCod_DoesNotSave()
    {
        SetupCollected();

        var changed = await CreateAggregator().AggregateAsync(new DateOnly(2026, 12, 14));

        changed.Should().Be(0);
        _unitOfWork.Verify(u => u.SaveChangesAsync(It.IsAny<CancellationToken>()), Times.Never());
    }
}
