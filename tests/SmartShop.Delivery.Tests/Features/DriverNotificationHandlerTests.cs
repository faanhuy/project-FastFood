using FluentAssertions;
using Moq;
using SmartShop.Delivery.Application.Common.Interfaces;
using SmartShop.Delivery.Application.Features.Notifications.Commands.MarkAllDriverNotificationsRead;
using SmartShop.Delivery.Application.Features.Notifications.Commands.MarkDriverNotificationRead;
using SmartShop.Delivery.Application.Features.Notifications.Queries.GetDriverNotifications;
using SmartShop.Delivery.Domain.Common.Exceptions;
using SmartShop.Delivery.Domain.Entities;
using SmartShop.Delivery.Domain.Interfaces;
using Xunit;

namespace SmartShop.Delivery.Tests.Features;

public class DriverNotificationHandlerTests
{
    private readonly Mock<IDriverNotificationRepository> _notifications = new();
    private readonly Mock<IUnitOfWork> _unitOfWork = new();

    private static DriverNotification CreateNotification(Guid userId) =>
        DriverNotification.Create(
            userId,
            "notification.shipmentAssignedTitle",
            "notification.shipmentAssignedBody",
            "{\"shipmentCode\":\"SHP-1\"}",
            Guid.NewGuid(),
            Guid.NewGuid());

    [Fact]
    public async Task GetNotifications_ReturnsLatestItemsAndUnreadCount()
    {
        var userId = Guid.NewGuid();
        var first = CreateNotification(userId);
        var second = CreateNotification(userId);
        second.MarkAsRead();

        _notifications
            .Setup(r => r.GetByUserIdAsync(userId, It.IsAny<int>(), It.IsAny<CancellationToken>()))
            .ReturnsAsync(new List<DriverNotification> { first, second });
        _notifications
            .Setup(r => r.CountUnreadAsync(userId, It.IsAny<CancellationToken>()))
            .ReturnsAsync(1);

        var result = await new GetDriverNotificationsQueryHandler(_notifications.Object)
            .Handle(new GetDriverNotificationsQuery(userId), default);

        result.UnreadCount.Should().Be(1);
        result.Items.Should().HaveCount(2);
        result.Items[0].TitleKey.Should().Be("notification.shipmentAssignedTitle");
        result.Items[0].ShipmentId.Should().Be(first.ShipmentId);
        result.Items[1].IsRead.Should().BeTrue();
    }

    [Fact]
    public async Task MarkRead_OwnNotification_MarksAndSaves()
    {
        var userId = Guid.NewGuid();
        var notification = CreateNotification(userId);
        _notifications
            .Setup(r => r.GetByIdAsync(notification.Id, It.IsAny<CancellationToken>()))
            .ReturnsAsync(notification);

        var result = await new MarkDriverNotificationReadCommandHandler(
                _notifications.Object, _unitOfWork.Object)
            .Handle(new MarkDriverNotificationReadCommand(userId, notification.Id), default);

        result.Should().BeTrue();
        notification.IsRead.Should().BeTrue();
        notification.ReadAt.Should().NotBeNull();
        _unitOfWork.Verify(u => u.SaveChangesAsync(It.IsAny<CancellationToken>()), Times.Once());
    }

    [Fact]
    public async Task MarkRead_NotificationOfAnotherUser_ThrowsNotFoundWithoutSaving()
    {
        var notification = CreateNotification(Guid.NewGuid());
        _notifications
            .Setup(r => r.GetByIdAsync(notification.Id, It.IsAny<CancellationToken>()))
            .ReturnsAsync(notification);

        var act = () => new MarkDriverNotificationReadCommandHandler(
                _notifications.Object, _unitOfWork.Object)
            .Handle(new MarkDriverNotificationReadCommand(Guid.NewGuid(), notification.Id), default);

        await act.Should().ThrowAsync<NotFoundException>();
        notification.IsRead.Should().BeFalse();
        _unitOfWork.Verify(u => u.SaveChangesAsync(It.IsAny<CancellationToken>()), Times.Never());
    }

    [Fact]
    public async Task MarkAllRead_MarksEveryUnreadAndReturnsCount()
    {
        var userId = Guid.NewGuid();
        var unread = new List<DriverNotification>
        {
            CreateNotification(userId),
            CreateNotification(userId)
        };
        _notifications
            .Setup(r => r.GetUnreadByUserIdAsync(userId, It.IsAny<CancellationToken>()))
            .ReturnsAsync(unread);

        var count = await new MarkAllDriverNotificationsReadCommandHandler(
                _notifications.Object, _unitOfWork.Object)
            .Handle(new MarkAllDriverNotificationsReadCommand(userId), default);

        count.Should().Be(2);
        unread.Should().OnlyContain(n => n.IsRead);
        _unitOfWork.Verify(u => u.SaveChangesAsync(It.IsAny<CancellationToken>()), Times.Once());
    }

    [Fact]
    public async Task MarkAllRead_NothingUnread_DoesNotSave()
    {
        var userId = Guid.NewGuid();
        _notifications
            .Setup(r => r.GetUnreadByUserIdAsync(userId, It.IsAny<CancellationToken>()))
            .ReturnsAsync(new List<DriverNotification>());

        var count = await new MarkAllDriverNotificationsReadCommandHandler(
                _notifications.Object, _unitOfWork.Object)
            .Handle(new MarkAllDriverNotificationsReadCommand(userId), default);

        count.Should().Be(0);
        _unitOfWork.Verify(u => u.SaveChangesAsync(It.IsAny<CancellationToken>()), Times.Never());
    }
}
