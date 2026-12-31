using MediatR;
using SmartShop.Application.Interfaces;
using SmartShop.Domain.Common.Exceptions;
using SmartShop.Domain.Entities;
using SmartShop.Domain.Interfaces;

namespace SmartShop.Application.Features.Support;

public record SupportConversationDto(
    Guid Id,
    Guid? CustomerId,
    string CustomerName,
    string Status,
    Guid? AssignedStaffId,
    string? AssignedStaffName,
    string? LastMessagePreview,
    DateTime? LastMessageAt,
    int UnreadForCustomer,
    int UnreadForStaff,
    DateTime CreatedAt);

public record SupportMessageDto(
    Guid Id,
    Guid ConversationId,
    string SenderType,
    Guid? SenderId,
    string? SenderName,
    string Content,
    DateTime CreatedAt);

public record SupportSendResultDto(
    SupportMessageDto Message,
    SupportConversationDto Conversation);

internal static class SupportChatMapper
{
    public static SupportConversationDto ToDto(SupportConversation conversation)
    {
        return new SupportConversationDto(
            conversation.Id,
            conversation.CustomerId,
            conversation.CustomerName,
            conversation.Status,
            conversation.AssignedStaffId,
            conversation.AssignedStaffName,
            conversation.LastMessagePreview,
            conversation.LastMessageAt,
            conversation.UnreadForCustomer,
            conversation.UnreadForStaff,
            conversation.CreatedAt);
    }

    public static SupportMessageDto ToDto(SupportMessage message)
    {
        return new SupportMessageDto(
            message.Id,
            message.ConversationId,
            message.SenderType,
            message.SenderId,
            message.SenderName,
            message.Content,
            message.CreatedAt);
    }
}

public record StartSupportConversationCommand(
    Guid? CustomerId,
    string? GuestToken,
    string? CustomerName) : IRequest<SupportConversationDto>;

public class StartSupportConversationCommandHandler(
    ISupportConversationRepository repository,
    IUnitOfWork unitOfWork)
    : IRequestHandler<StartSupportConversationCommand, SupportConversationDto>
{
    public async Task<SupportConversationDto> Handle(
        StartSupportConversationCommand request,
        CancellationToken cancellationToken)
    {
        SupportConversation? existing = null;

        if (request.CustomerId.HasValue)
            existing = await repository.GetActiveByCustomerAsync(request.CustomerId.Value, cancellationToken);
        else if (!string.IsNullOrWhiteSpace(request.GuestToken))
            existing = await repository.GetActiveByGuestTokenAsync(request.GuestToken, cancellationToken);

        if (existing is not null)
            return SupportChatMapper.ToDto(existing);

        var conversation = SupportConversation.Create(
            request.CustomerId,
            request.GuestToken,
            request.CustomerName);

        await repository.AddAsync(conversation, cancellationToken);
        await unitOfWork.SaveChangesAsync(cancellationToken);

        return SupportChatMapper.ToDto(conversation);
    }
}

public record GetSupportMessagesQuery(
    Guid ConversationId,
    Guid? CustomerId = null,
    string? GuestToken = null,
    bool AdminAccess = false) : IRequest<List<SupportMessageDto>>;

public class GetSupportMessagesQueryHandler(ISupportConversationRepository repository)
    : IRequestHandler<GetSupportMessagesQuery, List<SupportMessageDto>>
{
    public async Task<List<SupportMessageDto>> Handle(
        GetSupportMessagesQuery request,
        CancellationToken cancellationToken)
    {
        var conversation = await repository.GetByIdAsync(request.ConversationId, true, cancellationToken)
            ?? throw new NotFoundException("SupportConversation", request.ConversationId);

        if (!request.AdminAccess)
        {
            var owned = (request.CustomerId.HasValue && conversation.CustomerId == request.CustomerId)
                || (!string.IsNullOrWhiteSpace(request.GuestToken)
                    && conversation.GuestToken == request.GuestToken);
            if (!owned)
                throw new UnauthorizedException("error.unauthorized", null);
        }

        return conversation.Messages
            .OrderBy(m => m.CreatedAt)
            .Select(SupportChatMapper.ToDto)
            .ToList();
    }
}

public record SendSupportMessageCommand(
    Guid ConversationId,
    string SenderType,
    Guid? SenderId,
    string? SenderName,
    string Content,
    string? GuestToken = null) : IRequest<SupportSendResultDto>;

public class SendSupportMessageCommandHandler(
    ISupportConversationRepository repository,
    IUnitOfWork unitOfWork)
    : IRequestHandler<SendSupportMessageCommand, SupportSendResultDto>
{
    public async Task<SupportSendResultDto> Handle(
        SendSupportMessageCommand request,
        CancellationToken cancellationToken)
    {
        var conversation = await repository.GetByIdAsync(request.ConversationId, false, cancellationToken)
            ?? throw new NotFoundException("SupportConversation", request.ConversationId);

        if (request.SenderType == "Customer")
        {
            var owned = (request.SenderId.HasValue && conversation.CustomerId == request.SenderId)
                || (!string.IsNullOrWhiteSpace(request.GuestToken)
                    && conversation.GuestToken == request.GuestToken);
            if (!owned)
                throw new UnauthorizedException("error.unauthorized", null);
        }

        var message = conversation.AddMessage(
            request.SenderType,
            request.SenderId,
            request.SenderName,
            request.Content);

        await repository.AddMessageAsync(message, cancellationToken);
        await unitOfWork.SaveChangesAsync(cancellationToken);

        return new SupportSendResultDto(
            SupportChatMapper.ToDto(message),
            SupportChatMapper.ToDto(conversation));
    }
}

public record GetAdminSupportConversationsQuery(string? Status) : IRequest<List<SupportConversationDto>>;

public class GetAdminSupportConversationsQueryHandler(ISupportConversationRepository repository)
    : IRequestHandler<GetAdminSupportConversationsQuery, List<SupportConversationDto>>
{
    public async Task<List<SupportConversationDto>> Handle(
        GetAdminSupportConversationsQuery request,
        CancellationToken cancellationToken)
    {
        var items = await repository.GetAdminListAsync(request.Status, cancellationToken);
        return items.Select(SupportChatMapper.ToDto).ToList();
    }
}

public record AssignSupportConversationCommand(
    Guid ConversationId,
    Guid StaffId,
    string? StaffName) : IRequest<SupportConversationDto>;

public class AssignSupportConversationCommandHandler(
    ISupportConversationRepository repository,
    IUnitOfWork unitOfWork)
    : IRequestHandler<AssignSupportConversationCommand, SupportConversationDto>
{
    public async Task<SupportConversationDto> Handle(
        AssignSupportConversationCommand request,
        CancellationToken cancellationToken)
    {
        var conversation = await repository.GetByIdAsync(request.ConversationId, false, cancellationToken)
            ?? throw new NotFoundException("SupportConversation", request.ConversationId);

        conversation.AssignStaff(request.StaffId, request.StaffName);
        await unitOfWork.SaveChangesAsync(cancellationToken);

        return SupportChatMapper.ToDto(conversation);
    }
}

public record CloseSupportConversationCommand(Guid ConversationId) : IRequest<bool>;

public class CloseSupportConversationCommandHandler(
    ISupportConversationRepository repository,
    IUnitOfWork unitOfWork)
    : IRequestHandler<CloseSupportConversationCommand, bool>
{
    public async Task<bool> Handle(
        CloseSupportConversationCommand request,
        CancellationToken cancellationToken)
    {
        var conversation = await repository.GetByIdAsync(request.ConversationId, false, cancellationToken)
            ?? throw new NotFoundException("SupportConversation", request.ConversationId);

        conversation.Close();
        await unitOfWork.SaveChangesAsync(cancellationToken);
        return true;
    }
}

public record MarkSupportConversationReadCommand(Guid ConversationId, bool ByCustomer) : IRequest<bool>;

public class MarkSupportConversationReadCommandHandler(
    ISupportConversationRepository repository,
    IUnitOfWork unitOfWork)
    : IRequestHandler<MarkSupportConversationReadCommand, bool>
{
    public async Task<bool> Handle(
        MarkSupportConversationReadCommand request,
        CancellationToken cancellationToken)
    {
        var conversation = await repository.GetByIdAsync(request.ConversationId, false, cancellationToken)
            ?? throw new NotFoundException("SupportConversation", request.ConversationId);

        conversation.MarkRead(request.ByCustomer);
        await unitOfWork.SaveChangesAsync(cancellationToken);
        return true;
    }
}

public record GetSupportUnreadCountQuery : IRequest<int>;

public class GetSupportUnreadCountQueryHandler(ISupportConversationRepository repository)
    : IRequestHandler<GetSupportUnreadCountQuery, int>
{
    public Task<int> Handle(GetSupportUnreadCountQuery request, CancellationToken cancellationToken)
        => repository.GetUnreadForStaffAsync(cancellationToken);
}
