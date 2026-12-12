using MediatR;
using SmartShop.Application.Interfaces;
using SmartShop.Domain.Entities;
using SmartShop.Domain.Interfaces;
using FeedbackEntity = SmartShop.Domain.Entities.Feedback;

namespace SmartShop.Application.Features.Feedback.Commands.SubmitFeedback;

public class SubmitFeedbackCommandHandler(
    IFeedbackRepository repository,
    IUnitOfWork unitOfWork)
    : IRequestHandler<SubmitFeedbackCommand, FeedbackDto>
{
    public async Task<FeedbackDto> Handle(
        SubmitFeedbackCommand request, CancellationToken cancellationToken)
    {
        var feedback = FeedbackEntity.Create(
            request.UserId,
            request.Source,
            request.Category,
            request.Subject,
            request.Message,
            request.Rating,
            request.ContactEmail,
            request.ContactPhone,
            request.OrderId,
            request.ShipmentId,
            request.PageUrl);

        await repository.AddAsync(feedback, cancellationToken);
        await unitOfWork.SaveChangesAsync(cancellationToken);

        return FeedbackDto.From(feedback);
    }
}
