using MediatR;

namespace SmartShop.Application.Features.AI.Commands.StreamMessage;

public record StreamMessageCommand : IStreamRequest<ChatStreamEvent>
{
    public string Message { get; init; } = string.Empty;
    public Guid? SessionId { get; init; }
}

public record ChatStreamEvent(string Type, string Data);