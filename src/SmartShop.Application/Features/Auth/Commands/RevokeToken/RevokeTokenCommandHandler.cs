using MediatR;
using SmartShop.Application.Common.Interfaces;
using SmartShop.Domain.Common.Exceptions;
using SmartShop.Application.Interfaces;
using SmartShop.Domain.Interfaces;

namespace SmartShop.Application.Features.Auth.Commands.RevokeToken;

public class RevokeTokenCommandHandler(
    IUserRepository userRepository,
    IUnitOfWork unitOfWork,
    ITokenHasher tokenHasher
) : IRequestHandler<RevokeTokenCommand>
{
    public async Task Handle(RevokeTokenCommand request, CancellationToken cancellationToken)
    {
        // Refresh token lưu dạng hash → phải hash trước khi tra, fallback plaintext cho token cũ.
        var tokenHash = tokenHasher.Hash(request.RefreshToken);
        var user = await userRepository.GetByRefreshTokenHashAsync(tokenHash, cancellationToken)
            ?? await userRepository.GetByRefreshTokenAsync(request.RefreshToken, cancellationToken);

        if (user is null)
            throw new UnauthorizedException("error.auth_refresh_token_revoked", null);

        user.RevokeRefreshToken();
        await unitOfWork.SaveChangesAsync(cancellationToken);
    }
}
