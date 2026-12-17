using FluentAssertions;
using Moq;
using SmartShop.Application.Features.Feedback.Commands.SubmitFeedback;
using SmartShop.Application.Interfaces;
using SmartShop.Domain.Entities;
using SmartShop.Domain.Enums;
using SmartShop.Domain.Interfaces;
using Xunit;

namespace SmartShop.Application.Tests.Feedbacks;

public class SubmitFeedbackCommandHandlerTests
{
    private readonly Mock<IFeedbackRepository> _repo = new();
    private readonly Mock<IUnitOfWork> _uow = new();

    private SubmitFeedbackCommandHandler CreateHandler() => new(_repo.Object, _uow.Object);

    private static SubmitFeedbackCommand ValidCommand() => new(
        UserId: Guid.NewGuid(),
        Source: FeedbackSource.Web,
        Category: FeedbackCategory.WebsiteIssue,
        Subject: "Lỗi trang",
        Message: "Trang sản phẩm bị lỗi khi lọc theo giá.",
        Rating: 4,
        ContactEmail: "user@example.com",
        ContactPhone: null,
        OrderId: null,
        ShipmentId: null,
        PageUrl: "/products");

    [Fact]
    public async Task Handle_ValidCommand_CreatesFeedbackAndSaves()
    {
        _uow.Setup(u => u.SaveChangesAsync(default)).ReturnsAsync(1);

        var result = await CreateHandler().Handle(ValidCommand(), default);

        result.Should().NotBeNull();
        result.Source.Should().Be(FeedbackSource.Web);
        result.Category.Should().Be(FeedbackCategory.WebsiteIssue);
        result.Status.Should().Be(FeedbackStatus.New);
        result.Rating.Should().Be(4);

        _repo.Verify(r => r.AddAsync(It.Is<Feedback>(f =>
            f.Message == "Trang sản phẩm bị lỗi khi lọc theo giá." &&
            f.Source == FeedbackSource.Web), default), Times.Once);
        _uow.Verify(u => u.SaveChangesAsync(default), Times.Once);
    }

    [Fact]
    public async Task Handle_TrimsWhitespaceAndNullsEmptyContact()
    {
        _uow.Setup(u => u.SaveChangesAsync(default)).ReturnsAsync(1);
        var command = ValidCommand() with
        {
            Message = "   Nội dung góp ý hợp lệ   ",
            ContactEmail = "   ",
            ContactPhone = "  0901234567  "
        };

        var result = await CreateHandler().Handle(command, default);

        result.Message.Should().Be("Nội dung góp ý hợp lệ");
        result.ContactEmail.Should().BeNull();
        result.ContactPhone.Should().Be("0901234567");
    }
}
