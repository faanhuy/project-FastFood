using FluentAssertions;
using Microsoft.Extensions.Logging;
using Moq;
using Xunit;
using SmartShop.Application.Common.Interfaces;
using SmartShop.Application.Features.Auth.Commands.ForgotPassword;
using SmartShop.Application.Interfaces;
using SmartShop.Domain.Entities;
using SmartShop.Domain.Interfaces;

namespace SmartShop.Application.Tests.Auth;

public class ForgotPasswordCommandHandlerTests
{
    private readonly Mock<IUserRepository> _userRepo = new();
    private readonly Mock<IPasswordHasher> _hasher = new();
    private readonly Mock<IEmailService> _email = new();
    private readonly Mock<IUnitOfWork> _uow = new();
    private readonly Mock<ILogger<ForgotPasswordCommandHandler>> _logger = new();

    private ForgotPasswordCommandHandler CreateHandler() =>
        new(_userRepo.Object, _hasher.Object, _email.Object, _uow.Object, _logger.Object);

    private void SetupHappyPath(string email = "user@test.com")
    {
        var user = User.Create(email, "old-hash", "Jane", "Doe");
        _userRepo.Setup(r => r.GetByEmailAsync(email, default)).ReturnsAsync(user);
        _email.Setup(e => e.SendPasswordResetAsync(email, "Jane Doe", It.IsAny<string>()))
            .Returns(Task.CompletedTask);
        _hasher.Setup(h => h.Hash(It.IsAny<string>())).Returns("new-hash");
        _uow.Setup(u => u.SaveChangesAsync(default)).ReturnsAsync(1);
    }

    [Fact]
    public async Task Handle_UserExists_SendsTempPasswordEmail_AndUpdatesPassword()
    {
        SetupHappyPath();

        await CreateHandler().Handle(
            new ForgotPasswordCommand("user@test.com"), default);

        _email.Verify(e => e.SendPasswordResetAsync(
            "user@test.com", "Jane Doe", It.Is<string>(p => !string.IsNullOrEmpty(p))), Times.Once);
        _hasher.Verify(h => h.Hash(It.IsAny<string>()), Times.Once);
        _uow.Verify(u => u.SaveChangesAsync(default), Times.Once);
    }

    [Fact]
    public async Task Handle_EmailSendThrows_DoesNotChangePassword()
    {
        SetupHappyPath();
        _email.Setup(e => e.SendPasswordResetAsync(
                It.IsAny<string>(), It.IsAny<string>(), It.IsAny<string>()))
            .ThrowsAsync(new InvalidOperationException("SMTP down"));

        await CreateHandler().Handle(
            new ForgotPasswordCommand("user@test.com"), default);

        _hasher.Verify(h => h.Hash(It.IsAny<string>()), Times.Never);
        _uow.Verify(u => u.SaveChangesAsync(default), Times.Never);
    }

    [Fact]
    public async Task Handle_UserNotFound_ReturnsWithoutSideEffects()
    {
        _userRepo.Setup(r => r.GetByEmailAsync("unknown@test.com", default))
            .ReturnsAsync((User?)null);

        await CreateHandler().Handle(
            new ForgotPasswordCommand("unknown@test.com"), default);

        _email.Verify(e => e.SendPasswordResetAsync(
            It.IsAny<string>(), It.IsAny<string>(), It.IsAny<string>()), Times.Never);
        _uow.Verify(u => u.SaveChangesAsync(default), Times.Never);
    }
}
