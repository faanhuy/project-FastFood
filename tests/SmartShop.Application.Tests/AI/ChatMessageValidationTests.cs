using FluentAssertions;
using FluentValidation;
using Xunit;
using SmartShop.Application.Behaviours;
using SmartShop.Application.Features.AI.Commands.SendMessage;
using SmartShop.Application.Features.AI.Commands.StreamMessage;

namespace SmartShop.Application.Tests.AI;

public class ChatMessageValidationTests
{
    [Theory]
    [InlineData("", "validation.chat_message_required")]
    [InlineData("   ", "validation.chat_message_required")]
    public void StreamValidator_BlankMessage_ReturnsRequiredKey(string message, string expectedKey)
    {
        var result = new StreamMessageCommandValidator()
            .Validate(new StreamMessageCommand { Message = message });

        result.Errors.Should().ContainSingle().Which.ErrorMessage.Should().Be(expectedKey);
    }

    [Theory]
    [InlineData(1000, true)]
    [InlineData(1001, false)]
    public void Validators_EnforceMaxLength(int length, bool expected)
    {
        var message = new string('a', length);

        new StreamMessageCommandValidator()
            .Validate(new StreamMessageCommand { Message = message }).IsValid.Should().Be(expected);
        new SendMessageCommandValidator()
            .Validate(new SendMessageCommand { Message = message }).IsValid.Should().Be(expected);
    }

    [Fact]
    public async Task StreamBehaviour_InvalidRequest_ThrowsWithoutCallingHandler()
    {
        var handlerCalled = false;
        var behaviour = new ValidationStreamBehaviour<StreamMessageCommand, ChatStreamEvent>(
            [new StreamMessageCommandValidator()]);

        var act = async () =>
        {
            await foreach (var _ in behaviour.Handle(new StreamMessageCommand(), Next, default)) { }
        };

        await act.Should().ThrowAsync<ValidationException>();
        handlerCalled.Should().BeFalse();

        IAsyncEnumerable<ChatStreamEvent> Next()
        {
            handlerCalled = true;
            return Events();
        }
    }

    [Fact]
    public async Task StreamBehaviour_ValidRequest_PassesEventsThrough()
    {
        var behaviour = new ValidationStreamBehaviour<StreamMessageCommand, ChatStreamEvent>(
            [new StreamMessageCommandValidator()]);
        var received = new List<ChatStreamEvent>();

        await foreach (var item in behaviour.Handle(
            new StreamMessageCommand { Message = "Hello" }, () => Events(), default))
        {
            received.Add(item);
        }

        received.Should().Equal(new ChatStreamEvent("token", "a"));
    }

    private static async IAsyncEnumerable<ChatStreamEvent> Events()
    {
        await Task.Yield();
        yield return new ChatStreamEvent("token", "a");
    }
}
