using SmartShop.Domain.Entities;
using SmartShop.Domain.Enums;
using FeedbackEntity = SmartShop.Domain.Entities.Feedback;

namespace SmartShop.Application.Features.Feedback;

public record FeedbackDto(
    Guid Id,
    Guid? UserId,
    FeedbackSource Source,
    FeedbackCategory Category,
    string? Subject,
    string Message,
    int? Rating,
    string? ContactEmail,
    string? ContactPhone,
    Guid? OrderId,
    Guid? ShipmentId,
    string? PageUrl,
    FeedbackStatus Status,
    string? AdminNote,
    DateTime CreatedAt)
{
    public static FeedbackDto From(FeedbackEntity feedback) => new(
        feedback.Id, feedback.UserId, feedback.Source, feedback.Category,
        feedback.Subject, feedback.Message, feedback.Rating,
        feedback.ContactEmail, feedback.ContactPhone,
        feedback.OrderId, feedback.ShipmentId, feedback.PageUrl,
        feedback.Status, feedback.AdminNote, feedback.CreatedAt);
}
