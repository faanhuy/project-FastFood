using FluentAssertions;
using Microsoft.EntityFrameworkCore;
using Xunit;
using SmartShop.Domain.Entities;
using SmartShop.Infrastructure.Data;
using SmartShop.Infrastructure.Repositories;

namespace SmartShop.Application.Tests.AI;

public class ChatSessionRepositoryTests
{
    private readonly DbContextOptions<ApplicationDbContext> _options =
        new DbContextOptionsBuilder<ApplicationDbContext>()
            .UseInMemoryDatabase(Guid.NewGuid().ToString())
            .Options;

    [Theory]
    [InlineData(false)]
    [InlineData(true)] // EF quét thay đổi trước khi repository kịp Add tin nhắn mới
    public async Task ExistingSession_CanSaveNewMessagesOnLaterRequests(bool detectChangesFirst)
    {
        var sessionId = await CreateSessionAsync();

        // Mỗi request dùng một DbContext riêng
        for (var turn = 2; turn <= 3; turn++)
        {
            await using var db = new ApplicationDbContext(_options);
            var repository = new ChatSessionRepository(db);
            var session = (await repository.GetByIdAsync(sessionId))!;

            foreach (var role in new[] { "user", "assistant" })
            {
                session.AddMessage(role, $"{role} {turn}");
                if (detectChangesFirst) db.ChangeTracker.DetectChanges();
                await repository.UpdateAsync(session);
                await db.SaveChangesAsync();
            }
        }

        await using var verify = new ApplicationDbContext(_options);
        (await verify.ChatMessages.CountAsync(m => m.ChatSessionId == sessionId)).Should().Be(5);
    }

    private async Task<Guid> CreateSessionAsync()
    {
        await using var db = new ApplicationDbContext(_options);
        var session = ChatSession.Create();
        session.AddMessage("user", "user 1");
        await new ChatSessionRepository(db).AddAsync(session);
        await db.SaveChangesAsync();
        return session.Id;
    }
}
