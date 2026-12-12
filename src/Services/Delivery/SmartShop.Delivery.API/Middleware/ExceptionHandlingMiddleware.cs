using System.Text.Json;
using FluentValidation;
using SmartShop.Delivery.Domain.Common.Exceptions;

namespace SmartShop.Delivery.API.Middleware;

/// <summary>
/// Đổi exception domain/application thành JSON HTTP (tương đương ExceptionInterceptor của Inventory):
/// NotFound → 404, Conflict → 409, Forbidden → 403, Validation → 400, còn lại → 500.
/// </summary>
public class ExceptionHandlingMiddleware(
    RequestDelegate next,
    ILogger<ExceptionHandlingMiddleware> logger)
{
    private static readonly JsonSerializerOptions JsonOptions = new(JsonSerializerDefaults.Web);

    public async Task InvokeAsync(HttpContext context)
    {
        try
        {
            await next(context);
        }
        catch (Exception ex)
        {
            if (context.Response.HasStarted)
            {
                logger.LogError(ex, "Exception after the response started; cannot write an error body.");
                throw;
            }

            await WriteErrorAsync(context, ex);
        }
    }

    private async Task WriteErrorAsync(HttpContext context, Exception exception)
    {
        context.Response.ContentType = "application/json";

        object body;
        switch (exception)
        {
            case NotFoundException notFound:
                context.Response.StatusCode = StatusCodes.Status404NotFound;
                body = new { message = notFound.Message };
                break;

            case ConflictException conflict:
                context.Response.StatusCode = StatusCodes.Status409Conflict;
                body = new { messageKey = conflict.MessageKey, @params = conflict.Params };
                break;

            case ForbiddenException forbidden:
                context.Response.StatusCode = StatusCodes.Status403Forbidden;
                body = new { messageKey = forbidden.MessageKey, @params = forbidden.Params };
                break;

            case ValidationException validation:
                context.Response.StatusCode = StatusCodes.Status400BadRequest;
                body = new
                {
                    message = "Validation failed",
                    errors = validation.Errors.Select(e => e.ErrorMessage).ToList()
                };
                break;

            default:
                // Không lộ chi tiết nội bộ cho client
                logger.LogError(exception, "Unhandled exception: {Message}", exception.Message);
                context.Response.StatusCode = StatusCodes.Status500InternalServerError;
                body = new { message = "Internal server error" };
                break;
        }

        await context.Response.WriteAsync(JsonSerializer.Serialize(body, JsonOptions));
    }
}
