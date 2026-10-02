using System.Runtime.CompilerServices;
using FluentAssertions;
using Moq;
using Xunit;
using SmartShop.Application.Common.Interfaces;
using SmartShop.Application.Features.AI.Commands.StreamMessage;
using SmartShop.Application.Interfaces;
using SmartShop.Domain.Entities;
using SmartShop.Domain.Interfaces;

namespace SmartShop.Application.Tests.AI;

public class StreamMessageCommandHandlerTests
{
    private readonly Mock<IFaqDocumentRepository> _faqRepo = new();
    private readonly Mock<IChatSessionRepository> _sessionRepo = new();
    private readonly Mock<IChatbotService> _chatbot = new();
    private readonly Mock<IUnitOfWork> _uow = new();

    public StreamMessageCommandHandlerTests()
    {
        _faqRepo
            .Setup(r => r.GetAllActiveAsync(It.IsAny<CancellationToken>()))
            .ReturnsAsync(Array.Empty<FaqDocument>());

        _uow
            .Setup(u => u.SaveChangesAsync(It.IsAny<CancellationToken>()))
            .ReturnsAsync(1);
    }

    private StreamMessageCommandHandler CreateHandler() =>
        new(_faqRepo.Object, _sessionRepo.Object, _chatbot.Object, _uow.Object);

    private void SetupReply(IAsyncEnumerable<string> reply) =>
        _chatbot
            .Setup(s => s.StreamReplyAsync(
                It.IsAny<string>(),
                It.IsAny<IReadOnlyList<FaqDocument>>(),
                It.IsAny<IReadOnlyList<(string Role, string Content)>>(),
                It.IsAny<CancellationToken>()))
            .Returns(reply);

    private static async IAsyncEnumerable<string> Tokens(params string[] tokens)
    {
        foreach (var token in tokens)
        {
            await Task.Yield();
            yield return token;
        }
    }

    private static async IAsyncEnumerable<string> TokensThenThrow(Exception exception, params string[] tokens)
    {
        await foreach (var token in Tokens(tokens))
            yield return token;

        throw exception;
    }

    private static async IAsyncEnumerable<string> CancelAfterFirstToken(
        CancellationTokenSource cts, [EnumeratorCancellation] CancellationToken ct = default)
    {
        await Task.Yield();
        yield return "partial";
        cts.Cancel();
        cts.Token.ThrowIfCancellationRequested();
    }

    private static async Task<List<ChatStreamEvent>> ReadAll(IAsyncEnumerable<ChatStreamEvent> stream)
    {
        var events = new List<ChatStreamEvent>();
        await foreach (var item in stream)
            events.Add(item);
        return events;
    }

    private ChatSession CaptureAddedSession()
    {
        var invocation = _sessionRepo.Invocations
            .Single(i => i.Method.Name == nameof(IChatSessionRepository.AddAsync));
        return (ChatSession)invocation.Arguments[0];
    }

    [Fact]
    public async Task Handle_NewSession_EmitsSessionThenTokensInOrder()
    {
        SetupReply(Tokens("Xin ", "chào"));

        var events = await ReadAll(CreateHandler()
            .Handle(new StreamMessageCommand { Message = "Hello" }, default));

        var session = CaptureAddedSession();
        events.Should().Equal(
            new ChatStreamEvent("session", session.Id.ToString()),
            new ChatStreamEvent("token", "Xin "),
            new ChatStreamEvent("token", "chào"));
    }

    [Fact]
    public async Task Handle_CompletedStream_SavesQuestionAndFullReply()
    {
        SetupReply(Tokens("Xin ", "chào"));

        await ReadAll(CreateHandler().Handle(new StreamMessageCommand { Message = "Hello" }, default));

        CaptureAddedSession().Messages.Select(m => (m.Role, m.Content))
            .Should().Equal(("user", "Hello"), ("assistant", "Xin chào"));
        _uow.Verify(u => u.SaveChangesAsync(It.IsAny<CancellationToken>()), Times.Exactly(2));
    }

    [Fact]
    public async Task Handle_BeforeFirstEvent_QuestionIsAlreadySaved()
    {
        SetupReply(Tokens("reply"));

        await using var enumerator = CreateHandler()
            .Handle(new StreamMessageCommand { Message = "Hello" }, default)
            .GetAsyncEnumerator();

        (await enumerator.MoveNextAsync()).Should().BeTrue();

        enumerator.Current.Type.Should().Be("session");
        CaptureAddedSession().Messages.Should().ContainSingle().Which.Role.Should().Be("user");
        _uow.Verify(u => u.SaveChangesAsync(It.IsAny<CancellationToken>()), Times.Once);
    }

    [Fact]
    public async Task Handle_ExistingSession_ReusesItAndSendsLast5WithoutNewQuestion()
    {
        var existing = ChatSession.Create();
        for (var i = 0; i < 7; i++)
            existing.AddMessage("user", $"message {i}");

        _sessionRepo
            .Setup(r => r.GetByIdAsync(existing.Id, It.IsAny<CancellationToken>()))
            .ReturnsAsync(existing);

        IReadOnlyList<(string Role, string Content)>? history = null;
        _chatbot
            .Setup(s => s.StreamReplyAsync(
                It.IsAny<string>(),
                It.IsAny<IReadOnlyList<FaqDocument>>(),
                It.IsAny<IReadOnlyList<(string Role, string Content)>>(),
                It.IsAny<CancellationToken>()))
            .Callback<string, IReadOnlyList<FaqDocument>, IReadOnlyList<(string Role, string Content)>, CancellationToken>(
                (_, _, h, _) => history = h)
            .Returns(Tokens("reply"));

        var events = await ReadAll(CreateHandler()
            .Handle(new StreamMessageCommand { Message = "new question", SessionId = existing.Id }, default));

        events[0].Data.Should().Be(existing.Id.ToString());
        history.Should().HaveCount(5);
        history!.Select(h => h.Content).Should().NotContain("new question");
        _sessionRepo.Verify(r => r.AddAsync(It.IsAny<ChatSession>(), It.IsAny<CancellationToken>()), Times.Never);
        _sessionRepo.Verify(r => r.UpdateAsync(existing, It.IsAny<CancellationToken>()), Times.Exactly(2));
    }

    [Fact]
    public async Task Handle_ChatbotFailsMidStream_SavesPartialReplyAndRethrows()
    {
        SetupReply(TokensThenThrow(new InvalidOperationException("boom"), "partial"));

        var act = () => ReadAll(CreateHandler()
            .Handle(new StreamMessageCommand { Message = "Hello" }, default));

        await act.Should().ThrowAsync<InvalidOperationException>();
        CaptureAddedSession().Messages.Last().Content.Should().Be("partial");
        _uow.Verify(u => u.SaveChangesAsync(It.IsAny<CancellationToken>()), Times.Exactly(2));
    }

    [Fact]
    public async Task Handle_ChatbotFailsBeforeAnyToken_SavesOnlyQuestion()
    {
        SetupReply(TokensThenThrow(new InvalidOperationException("boom")));

        var act = () => ReadAll(CreateHandler()
            .Handle(new StreamMessageCommand { Message = "Hello" }, default));

        await act.Should().ThrowAsync<InvalidOperationException>();
        CaptureAddedSession().Messages.Should().ContainSingle().Which.Role.Should().Be("user");
        _uow.Verify(u => u.SaveChangesAsync(It.IsAny<CancellationToken>()), Times.Once);
    }

    [Fact]
    public async Task Handle_ClientCancels_SavesPartialReplyWithUncancelledToken()
    {
        using var cts = new CancellationTokenSource();
        SetupReply(CancelAfterFirstToken(cts));

        var act = () => ReadAll(CreateHandler()
            .Handle(new StreamMessageCommand { Message = "Hello" }, cts.Token));

        await act.Should().ThrowAsync<OperationCanceledException>();
        CaptureAddedSession().Messages.Last().Content.Should().Be("partial");
        _uow.Verify(u => u.SaveChangesAsync(CancellationToken.None), Times.Once);
    }

    [Fact]
    public async Task Handle_ConsumerStopsReading_SavesPartialReply()
    {
        SetupReply(Tokens("first", "second"));

        await foreach (var item in CreateHandler()
            .Handle(new StreamMessageCommand { Message = "Hello" }, default))
        {
            if (item.Type == "token") break;
        }

        CaptureAddedSession().Messages.Last().Content.Should().Be("first");
    }
}
