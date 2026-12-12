using MediatR;
using SmartShop.Application.Interfaces;
using SmartShop.Domain.Common.Exceptions;
using SmartShop.Domain.Entities;
using SmartShop.Domain.Interfaces;
using FeedbackEntity = SmartShop.Domain.Entities.Feedback;

namespace SmartShop.Application.Features.Feedback.Commands.UpdateFeedbackStatus;

public class UpdateFeedbackStatusCommandHandler(
    IFeedbackRepository repository,
    IUnitOfWork unitOfWork)
    : IRequestHandler<UpdateFeedbackStatusCommand, FeedbackDto>
{
    public async Task<FeedbackDto> Handle(
        UpdateFeedbackStatusCommand request, CancellationToken cancellationToken)
    {
        var feedback = await repository.GetByIdAsync(request.Id, cancellationToken)
            ?? throw new NotFoundException(nameof(FeedbackEntity), request.Id);

        feedback.UpdateStatus(request.Status, request.AdminNote);

        repository.Update(feedback);
        await unitOfWork.SaveChangesAsync(cancellationToken);

        return FeedbackDto.From(feedback);
    }
}
