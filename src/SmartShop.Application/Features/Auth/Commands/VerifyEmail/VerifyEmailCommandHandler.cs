using MediatR;
using SmartShop.Application.Common.Interfaces;
using SmartShop.Application.Features.Auth.Dtos;
using SmartShop.Application.Interfaces;
using SmartShop.Domain.Common.Exceptions;
using SmartShop.Domain.Interfaces;

namespace SmartShop.Application.Features.Auth.Commands.VerifyEmail;

public class VerifyEmailCommandHandler(
    IUserRepository userRepository,
    IPasswordHasher passwordHasher,
    IJwtTokenService jwtTokenService,
    ITokenHasher tokenHasher,
    IUnitOfWork unitOfWork
) : IRequestHandler<VerifyEmailCommand, AuthResponse>
{
    private const int MaxAttempts = 5;

    public async Task<AuthResponse> Handle(
        VerifyEmailCommand request, CancellationToken cancellationToken)
    {
        var user = await userRepository.GetByEmailAsync(request.Email, cancellationToken);
        if (user is null)
            throw new ConflictException("error.auth_email_verification_invalid", null);

        if (user.IsBanned)
            throw new ConflictException("error.account_banned_by_admin", null);

        if (user.EmailVerified)
            throw new ConflictException("error.auth_email_already_verified", null);

        var now = DateTime.UtcNow;
        if (user.EmailVerificationCodeHash is null || user.EmailVerificationExpiresAt <= now)
            throw new ConflictException("error.auth_email_verification_expired", null);

        if (user.EmailVerificationAttempts >= MaxAttempts)
            throw new ConflictException("error.auth_email_verification_too_many_attempts", null);

        if (!passwordHasher.Verify(request.Code, user.EmailVerificationCodeHash))
        {
            user.RecordFailedEmailVerificationAttempt();
            await unitOfWork.SaveChangesAsync(cancellationToken);
            throw new ConflictException("error.auth_email_verification_invalid", null);
        }

        user.MarkEmailVerified();

        var token = jwtTokenService.GenerateToken(user);
        var refreshToken = jwtTokenService.GenerateRefreshToken();
        var refreshExpiry = now.AddDays(7);
        user.SetRefreshToken(refreshToken, refreshExpiry, tokenHasher);

        await unitOfWork.SaveChangesAsync(cancellationToken);

        return new AuthResponse(
            token, refreshToken, refreshExpiry,
            user.Email, user.FirstName, user.LastName, user.Role);
    }
}
