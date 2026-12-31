using System.Security.Claims;
using MediatR;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.SignalR;
using SmartShop.Application.Features.Support;
using SmartShop.Domain.Interfaces;

namespace SmartShop.WebAPI.Hubs;

[AllowAnonymous]
public class SupportChatHub(
    IMediator mediator,
    ISupportConversationRepository conversationRepository) : Hub
{
    private const string AgentsGroup = "support-agents";

    public override async Task OnConnectedAsync()
    {
        if (IsAdmin)
            await Groups.AddToGroupAsync(Context.ConnectionId, AgentsGroup);

        await base.OnConnectedAsync();
    }

    public async Task JoinConversation(Guid conversationId, string? guestToken)
    {
        if (!await CanAccessAsync(conversationId, guestToken))
            throw new HubException("Support conversation access denied.");

        await Groups.AddToGroupAsync(Context.ConnectionId, ConversationGroup(conversationId));
    }

    public Task LeaveConversation(Guid conversationId)
        => Groups.RemoveFromGroupAsync(Context.ConnectionId, ConversationGroup(conversationId));

    public async Task SendMessage(Guid conversationId, string content, string? guestToken)
    {
        if (!await CanAccessAsync(conversationId, guestToken))
            throw new HubException("Support conversation access denied.");

        var senderId = Guid.TryParse(
            Context.User?.FindFirstValue(ClaimTypes.NameIdentifier), out var id)
            ? id
            : (Guid?)null;

        var result = await mediator.Send(new SendSupportMessageCommand(
            conversationId,
            IsAdmin ? "Staff" : "Customer",
            senderId,
            GetCurrentUserName(),
            content,
            guestToken));

        await Clients.GroupExcept(ConversationGroup(conversationId), Context.ConnectionId)
            .SendAsync("MessageReceived", result.Message);
        await Clients.Caller.SendAsync("MessageReceived", result.Message);
        await Clients.Group(AgentsGroup)
            .SendAsync("ConversationUpdated", result.Conversation);
    }

    public async Task Typing(Guid conversationId, bool isTyping, string? guestToken)
    {
        if (!await CanAccessAsync(conversationId, guestToken)) return;

        await Clients.GroupExcept(ConversationGroup(conversationId), Context.ConnectionId)
            .SendAsync("TypingChanged", new
            {
                conversationId,
                senderType = IsAdmin ? "Staff" : "Customer",
                senderName = GetCurrentUserName(),
                isTyping
            });
    }

    public async Task MarkRead(Guid conversationId, string? guestToken)
    {
        if (!await CanAccessAsync(conversationId, guestToken))
            throw new HubException("Support conversation access denied.");

        await mediator.Send(new MarkSupportConversationReadCommand(conversationId, !IsAdmin));
    }

    private bool IsAdmin => Context.User?.IsInRole("Admin") == true;

    private async Task<bool> CanAccessAsync(Guid conversationId, string? guestToken)
    {
        if (IsAdmin) return true;

        var conversation = await conversationRepository.GetByIdAsync(conversationId);
        if (conversation is null) return false;

        if (conversation.CustomerId.HasValue
            && Guid.TryParse(Context.User?.FindFirstValue(ClaimTypes.NameIdentifier), out var userId)
            && conversation.CustomerId == userId)
            return true;

        return !string.IsNullOrWhiteSpace(guestToken)
            && conversation.GuestToken == guestToken;
    }

    private static string ConversationGroup(Guid conversationId)
        => $"support-conversation-{conversationId}";

    private string? GetCurrentUserName()
    {
        var first = Context.User?.FindFirstValue(ClaimTypes.GivenName);
        var last = Context.User?.FindFirstValue(ClaimTypes.Surname);
        if (!string.IsNullOrWhiteSpace(first) || !string.IsNullOrWhiteSpace(last))
            return $"{first} {last}".Trim();
        return Context.User?.FindFirstValue(ClaimTypes.Name)
            ?? Context.User?.FindFirstValue(ClaimTypes.Email);
    }
}
