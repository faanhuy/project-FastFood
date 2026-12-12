using MediatR;

namespace SmartShop.Application.Features.Auth.Commands.ResendEmailVerification;

public record ResendEmailVerificationCommand(string Email) : IRequest;
