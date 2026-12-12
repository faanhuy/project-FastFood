using System.Security.Cryptography;
using MediatR;
using Microsoft.Extensions.Logging;
using SmartShop.Application.Common.Interfaces;
using SmartShop.Application.Features.Auth.Dtos;
using SmartShop.Application.Interfaces;
using SmartShop.Domain.Common.Exceptions;
using SmartShop.Domain.Entities;
using SmartShop.Domain.Interfaces;

namespace SmartShop.Application.Features.Auth.Commands.Register;

public class RegisterCommandHandler(
    IUserRepository userRepository,
    IPasswordHasher passwordHasher,
    IEmailService emailService,
    IUnitOfWork unitOfWork,
    ILogger<RegisterCommandHandler> logger
) : IRequestHandler<RegisterCommand, RegisterPendingResponse>
{
    private static readonly TimeSpan OtpLifetime = TimeSpan.FromMinutes(10);

    public async Task<RegisterPendingResponse> Handle(
        RegisterCommand request, CancellationToken cancellationToken)
    {
        if (await userRepository.ExistsAsync(request.Email, cancellationToken))
            throw new ConflictException("error.auth_email_exists",
                new Dictionary<string, string> { ["email"] = request.Email });

        var passwordHash = passwordHasher.Hash(request.Password);
        var user = User.Create(
            request.Email, passwordHash, request.FirstName, request.LastName,
            emailVerified: false);

        var otp = GenerateOtp();
        var now = DateTime.UtcNow;
        user.IssueEmailVerification(
            passwordHasher.Hash(otp), now.Add(OtpLifetime), now);

        await userRepository.AddAsync(user, cancellationToken);
        await unitOfWork.SaveChangesAsync(cancellationToken);

        try
        {
            await emailService.SendEmailVerificationAsync(
                user.Email, $"{user.FirstName} {user.LastName}".Trim(), otp);
        }
        catch (Exception ex)
        {
            // Không chặn đăng ký nếu SMTP lỗi: user có thể bấm gửi lại mã.
            logger.LogError(ex, "Không gửi được OTP xác thực email cho {Email}", user.Email);
        }

        return new RegisterPendingResponse(user.Email, RequiresEmailVerification: true);
    }

    private static string GenerateOtp()
        => RandomNumberGenerator.GetInt32(0, 1_000_000).ToString("D6");
}
