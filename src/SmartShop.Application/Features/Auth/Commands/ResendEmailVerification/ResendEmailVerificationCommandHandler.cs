using System.Security.Cryptography;
using MediatR;
using Microsoft.Extensions.Logging;
using SmartShop.Application.Common.Interfaces;
using SmartShop.Application.Interfaces;
using SmartShop.Domain.Interfaces;

namespace SmartShop.Application.Features.Auth.Commands.ResendEmailVerification;

public class ResendEmailVerificationCommandHandler(
    IUserRepository userRepository,
    IPasswordHasher passwordHasher,
    IEmailService emailService,
    IUnitOfWork unitOfWork,
    ILogger<ResendEmailVerificationCommandHandler> logger
) : IRequestHandler<ResendEmailVerificationCommand>
{
    private static readonly TimeSpan Cooldown = TimeSpan.FromSeconds(60);
    private static readonly TimeSpan OtpLifetime = TimeSpan.FromMinutes(10);

    public async Task Handle(
        ResendEmailVerificationCommand request, CancellationToken cancellationToken)
    {
        var user = await userRepository.GetByEmailAsync(request.Email, cancellationToken);

        // Im lặng khi email không tồn tại / đã xác thực / bị ban: không tiết lộ trạng thái tài khoản.
        if (user is null || user.IsBanned || user.EmailVerified)
            return;

        var now = DateTime.UtcNow;
        if (!user.CanResendEmailVerification(now, Cooldown))
            return;

        var otp = RandomNumberGenerator.GetInt32(0, 1_000_000).ToString("D6");
        user.IssueEmailVerification(passwordHasher.Hash(otp), now.Add(OtpLifetime), now);
        await unitOfWork.SaveChangesAsync(cancellationToken);

        try
        {
            await emailService.SendEmailVerificationAsync(
                user.Email, $"{user.FirstName} {user.LastName}".Trim(), otp);
        }
        catch (Exception ex)
        {
            logger.LogError(ex, "Không gửi lại được OTP xác thực email cho {Email}", user.Email);
        }
    }
}
