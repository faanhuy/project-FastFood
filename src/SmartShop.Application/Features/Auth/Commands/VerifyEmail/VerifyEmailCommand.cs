using MediatR;
using SmartShop.Application.Features.Auth.Dtos;

namespace SmartShop.Application.Features.Auth.Commands.VerifyEmail;

public record VerifyEmailCommand(string Email, string Code) : IRequest<AuthResponse>;
