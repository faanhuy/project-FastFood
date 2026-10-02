using System.Runtime.CompilerServices;
using System.Text;
using MediatR;
using SmartShop.Application.Common.Interfaces;
using SmartShop.Application.Interfaces;
using SmartShop.Domain.Entities;
using SmartShop.Domain.Interfaces;

namespace SmartShop.Application.Features.AI.Commands.StreamMessage;

public class StreamMessageCommandHandler(
    IFaqDocumentRepository faqRepo,
    IChatSessionRepository sessionRepo,
    IChatbotService chatbot,
    IUnitOfWork uow)
    : IStreamRequestHandler<StreamMessageCommand, ChatStreamEvent>
{
    public async IAsyncEnumerable<ChatStreamEvent> Handle(
        StreamMessageCommand cmd, [EnumeratorCancellation] CancellationToken ct)
    {
        ArgumentException.ThrowIfNullOrWhiteSpace(cmd.Message);

        // 1. Load hoặc tạo session
        var existing = cmd.SessionId is { } id ? await sessionRepo.GetByIdAsync(id, ct) : null;
        var session = existing ?? ChatSession.Create();
        var faqs = await faqRepo.GetAllActiveAsync(ct);

        // 2. Lấy history TRƯỚC khi thêm câu mới
        var history = session.Messages.OrderBy(m => m.CreatedAt).TakeLast(5)
            .Select(m => (m.Role, m.Content)).ToList();

        // 3. Lưu câu hỏi ngay để không mất nếu stream lỗi
        session.AddMessage("user", cmd.Message);
        if (existing is null) await sessionRepo.AddAsync(session, ct);
        else await sessionRepo.UpdateAsync(session, ct);
        await uow.SaveChangesAsync(ct);

        yield return new("session", session.Id.ToString());

        // 4. Phát token, đồng thời gom lại để lưu
        var answer = new StringBuilder();
        try   // yield được trong try/finally, KHÔNG được trong try có catch
        {
            await foreach (var token in chatbot
                .StreamReplyAsync(cmd.Message, faqs, history, ct).WithCancellation(ct))
            {
                answer.Append(token);
                yield return new("token", token);
            }
        }
        finally
        {
            var text = answer.ToString();
            if (!string.IsNullOrWhiteSpace(text))   // AddMessage throw nếu rỗng
            {
                session.AddMessage("assistant", text);
                // ct có thể đã bị huỷ nên dùng None
                await sessionRepo.UpdateAsync(session, CancellationToken.None);
                await uow.SaveChangesAsync(CancellationToken.None);
            }
        }
    }
}
