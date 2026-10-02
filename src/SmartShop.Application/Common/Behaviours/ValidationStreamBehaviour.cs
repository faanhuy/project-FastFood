using System.Runtime.CompilerServices;
using FluentValidation;
using MediatR;

namespace SmartShop.Application.Behaviours;

public class ValidationStreamBehaviour<TRequest, TResponse>(IEnumerable<IValidator<TRequest>> validators)
    : IStreamPipelineBehavior<TRequest, TResponse>
    where TRequest : notnull
{
    public async IAsyncEnumerable<TResponse> Handle(
        TRequest request,
        StreamHandlerDelegate<TResponse> next,
        [EnumeratorCancellation] CancellationToken cancellationToken)
    {
        var context = new ValidationContext<TRequest>(request);
        var failures = validators
            .SelectMany(v => v.Validate(context).Errors)
            .ToList();

        if (failures.Count != 0)
            throw new ValidationException(failures);

        await foreach (var item in next().WithCancellation(cancellationToken))
            yield return item;
    }
}