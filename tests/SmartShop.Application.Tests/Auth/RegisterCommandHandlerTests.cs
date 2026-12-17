using FluentAssertions;
using Microsoft.Extensions.Logging;
using Moq;
using Xunit;
using SmartShop.Application.Common.Interfaces;
using SmartShop.Application.Features.Auth.Commands.Register;
using SmartShop.Application.Interfaces;
using SmartShop.Domain.Entities;
using SmartShop.Domain.Interfaces;
using SmartShop.Domain.Common.Exceptions;

namespace SmartShop.Application.Tests.Auth;

public class RegisterCommandHandlerTests
{
    private readonly Mock<IUserRepository> _userRepo = new();
    private readonly Mock<IPasswordHasher> _hasher = new();
    private readonly Mock<IEmailService> _email = new();
    private readonly Mock<IUnitOfWork> _uow = new();
    private readonly Mock<ILogger<RegisterCommandHandler>> _logger = new();

    private RegisterCommandHandler CreateHandler() =>
        new(_userRepo.Object, _hasher.Object, _email.Object, _uow.Object, _logger.Object);

    private void SetupHappyPath(string email = "new@test.com", string password = "password")
    {
        _userRepo.Setup(r => r.ExistsAsync(email, default)).ReturnsAsync(false);
        _hasher.Setup(h => h.Hash(password)).Returns("hashed-password");
        _hasher.Setup(h => h.Hash(It.IsAny<string>())).Returns("hashed-otp");
        _email.Setup(e => e.SendEmailVerificationAsync(email, It.IsAny<string>(), It.IsAny<string>()))
            .Returns(Task.CompletedTask);
        _uow.Setup(u => u.SaveChangesAsync(default)).ReturnsAsync(1);
    }

    [Fact]
    public async Task Handle_NewEmail_CreatesUnverifiedUserAndReturnsPendingResponse()
    {
        SetupHappyPath();

        var result = await CreateHandler().Handle(
            new RegisterCommand("new@test.com", "password", "Jane", "Doe"), default);

        result.Email.Should().Be("new@test.com");
        result.RequiresEmailVerification.Should().BeTrue();

        _userRepo.Verify(r => r.AddAsync(
            It.Is<User>(u => !u.EmailVerified && u.Email == "new@test.com"), default), Times.Once);
        _uow.Verify(u => u.SaveChangesAsync(default), Times.Once);
    }

    [Fact]
    public async Task Handle_NewEmail_SendsOtpEmail()
    {
        SetupHappyPath();

        await CreateHandler().Handle(
            new RegisterCommand("new@test.com", "password", "Jane", "Doe"), default);

        _email.Verify(e => e.SendEmailVerificationAsync(
            "new@test.com",
            "Jane Doe",
            It.Is<string>(otp => otp.Length == 6)), Times.Once);
    }

    [Fact]
    public async Task Handle_DuplicateEmail_ThrowsConflictException()
    {
        _userRepo.Setup(r => r.ExistsAsync("exists@test.com", default)).ReturnsAsync(true);

        var act = () => CreateHandler().Handle(
            new RegisterCommand("exists@test.com", "password", "Jane", "Doe"), default);

        await act.Should().ThrowAsync<ConflictException>();
        _email.Verify(e => e.SendEmailVerificationAsync(
            It.IsAny<string>(), It.IsAny<string>(), It.IsAny<string>()), Times.Never);
    }

    [Fact]
    public async Task Handle_NewEmail_HashesPassword()
    {
        SetupHappyPath(password: "mypassword");

        await CreateHandler().Handle(
            new RegisterCommand("new@test.com", "mypassword", "Jane", "Doe"), default);

        _hasher.Verify(h => h.Hash("mypassword"), Times.Once);
    }

    [Fact]
    public async Task Handle_EmailSendFails_StillCompletesRegistration()
    {
        SetupHappyPath();
        _email.Setup(e => e.SendEmailVerificationAsync(
                It.IsAny<string>(), It.IsAny<string>(), It.IsAny<string>()))
            .ThrowsAsync(new InvalidOperationException("SMTP down"));

        var result = await CreateHandler().Handle(
            new RegisterCommand("new@test.com", "password", "Jane", "Doe"), default);

        result.RequiresEmailVerification.Should().BeTrue();
        _uow.Verify(u => u.SaveChangesAsync(default), Times.Once);
    }
}
