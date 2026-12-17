using FluentAssertions;
using Moq;
using SmartShop.Application.Features.Admin.Users.Commands.UpdateUserRole;
using SmartShop.Application.Interfaces;
using SmartShop.Domain.Common.Exceptions;
using SmartShop.Domain.Entities;
using SmartShop.Domain.Interfaces;
using Xunit;

namespace SmartShop.Application.Tests.Admin.Users;

public class UpdateUserRoleCommandHandlerTests
{
    private readonly Mock<IUserRepository> _userRepo = new();
    private readonly Mock<IUnitOfWork> _uow = new();

    private UpdateUserRoleCommandHandler CreateHandler() =>
        new(_userRepo.Object, _uow.Object);

    private static User CreateUser(string? role = null)
    {
        var user = User.Create("user@test.com", "hashed", "Jane", "Doe");
        if (role is not null)
            user.UpdateRole(role);
        return user;
    }

    [Fact]
    public async Task Handle_CourierRole_UpdatesRoleAndSavesChanges()
    {
        var user = CreateUser();
        var adminId = Guid.NewGuid();

        _userRepo.Setup(r => r.GetByIdAsync(user.Id, default)).ReturnsAsync(user);
        _uow.Setup(u => u.SaveChangesAsync(default)).ReturnsAsync(1);

        var result = await CreateHandler().Handle(
            new UpdateUserRoleCommand(user.Id, adminId, "Courier"), default);

        result.Role.Should().Be("Courier");
        user.Role.Should().Be("Courier");
        _uow.Verify(u => u.SaveChangesAsync(default), Times.Once);
    }

    [Fact]
    public async Task Handle_InvalidRole_ThrowsConflictExceptionWithMessageKey()
    {
        var adminId = Guid.NewGuid();

        var act = () => CreateHandler().Handle(
            new UpdateUserRoleCommand(Guid.NewGuid(), adminId, "SuperAdmin"), default);

        var ex = await act.Should().ThrowAsync<ConflictException>();
        ex.Which.MessageKey.Should().Be("error.user_role_invalid");
    }

    [Fact]
    public async Task Handle_LowercaseCustomerRole_ThrowsConflictExceptionBecauseRolesAreCaseSensitive()
    {
        var adminId = Guid.NewGuid();

        var act = () => CreateHandler().Handle(
            new UpdateUserRoleCommand(Guid.NewGuid(), adminId, "customer"), default);

        var ex = await act.Should().ThrowAsync<ConflictException>();
        ex.Which.MessageKey.Should().Be("error.user_role_invalid");
    }

    [Fact]
    public async Task Handle_AdminDemotesSelf_ThrowsConflictException()
    {
        var admin = CreateUser("Admin");

        _userRepo.Setup(r => r.GetByIdAsync(admin.Id, default)).ReturnsAsync(admin);

        var act = () => CreateHandler().Handle(
            new UpdateUserRoleCommand(admin.Id, admin.Id, "Customer"), default);

        var ex = await act.Should().ThrowAsync<ConflictException>();
        ex.Which.MessageKey.Should().Be("error.user_cannot_self_demote");
        admin.Role.Should().Be("Admin");
        _uow.Verify(u => u.SaveChangesAsync(It.IsAny<CancellationToken>()), Times.Never);
    }
}
