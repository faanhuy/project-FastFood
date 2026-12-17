using FluentAssertions;
using Moq;
using SmartShop.Application.Common.Interfaces;
using SmartShop.Application.Features.Auth.Commands.VerifyEmail;
using SmartShop.Application.Interfaces;
using SmartShop.Domain.Common.Exceptions;
using SmartShop.Domain.Entities;
using SmartShop.Domain.Interfaces;
using Xunit;

namespace SmartShop.Application.Tests.Auth;

public class VerifyEmailCommandHandlerTests
{
    private readonly Mock<IUserRepository> _userRepo = new();
    private readonly Mock<IPasswordHasher> _hasher = new();
    private readonly Mock<IJwtTokenService> _jwt = new();
    private readonly Mock<ITokenHasher> _tokenHasher = new();
    private readonly Mock<IUnitOfWork> _uow = new();

    private VerifyEmailCommandHandler CreateHandler() =>
        new(_userRepo.Object, _hasher.Object, _jwt.Object, _tokenHasher.Object, _uow.Object);

    private static User UnverifiedUser(string email = "new@test.com")
    {
        var user = User.Create(email, "hashed-password", "Jane", "Doe", emailVerified: false);
        user.IssueEmailVerification("otp-hash", DateTime.UtcNow.AddMinutes(10), DateTime.UtcNow);
        return user;
    }

    [Fact]
    public async Task Handle_ValidCode_MarksVerifiedAndReturnsTokens()
    {
        var user = UnverifiedUser();
        _userRepo.Setup(r => r.GetByEmailAsync("new@test.com", default)).ReturnsAsync(user);
        _hasher.Setup(h => h.Verify("123456", "otp-hash")).Returns(true);
        _jwt.Setup(j => j.GenerateToken(user)).Returns("jwt-token");
        _jwt.Setup(j => j.GenerateRefreshToken()).Returns("refresh-token");
        _tokenHasher.Setup(h => h.Hash("refresh-token")).Returns("hashed-refresh");
        _uow.Setup(u => u.SaveChangesAsync(default)).ReturnsAsync(1);

        var result = await CreateHandler().Handle(
            new VerifyEmailCommand("new@test.com", "123456"), default);

        result.Token.Should().Be("jwt-token");
        result.RefreshToken.Should().Be("refresh-token");
        user.EmailVerified.Should().BeTrue();
        user.EmailVerificationCodeHash.Should().BeNull();
        _uow.Verify(u => u.SaveChangesAsync(default), Times.Once);
    }

    [Fact]
    public async Task Handle_WrongCode_IncrementsAttemptsAndThrows()
    {
        var user = UnverifiedUser();
        _userRepo.Setup(r => r.GetByEmailAsync("new@test.com", default)).ReturnsAsync(user);
        _hasher.Setup(h => h.Verify("000000", "otp-hash")).Returns(false);
        _uow.Setup(u => u.SaveChangesAsync(default)).ReturnsAsync(1);

        var act = () => CreateHandler().Handle(
            new VerifyEmailCommand("new@test.com", "000000"), default);

        var ex = await act.Should().ThrowAsync<ConflictException>();
        ex.Which.MessageKey.Should().Be("error.auth_email_verification_invalid");
        user.EmailVerificationAttempts.Should().Be(1);
        user.EmailVerified.Should().BeFalse();
    }

    [Fact]
    public async Task Handle_ExpiredCode_Throws()
    {
        var user = User.Create("new@test.com", "hashed", "Jane", "Doe", emailVerified: false);
        user.IssueEmailVerification(
            "otp-hash", DateTime.UtcNow.AddMinutes(-1), DateTime.UtcNow.AddMinutes(-11));
        _userRepo.Setup(r => r.GetByEmailAsync("new@test.com", default)).ReturnsAsync(user);

        var act = () => CreateHandler().Handle(
            new VerifyEmailCommand("new@test.com", "123456"), default);

        var ex = await act.Should().ThrowAsync<ConflictException>();
        ex.Which.MessageKey.Should().Be("error.auth_email_verification_expired");
    }

    [Fact]
    public async Task Handle_AlreadyVerified_Throws()
    {
        var user = User.Create("new@test.com", "hashed", "Jane", "Doe");
        _userRepo.Setup(r => r.GetByEmailAsync("new@test.com", default)).ReturnsAsync(user);

        var act = () => CreateHandler().Handle(
            new VerifyEmailCommand("new@test.com", "123456"), default);

        var ex = await act.Should().ThrowAsync<ConflictException>();
        ex.Which.MessageKey.Should().Be("error.auth_email_already_verified");
    }
}
