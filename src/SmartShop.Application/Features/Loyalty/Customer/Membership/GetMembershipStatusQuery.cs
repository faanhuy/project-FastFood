using MediatR;
using SmartShop.Application.Common.Utilities;
using SmartShop.Application.Features.Loyalty.Dtos;
using SmartShop.Domain.Interfaces;

namespace SmartShop.Application.Features.Loyalty.Customer.Membership;

public record GetMembershipStatusQuery(Guid UserId) : IRequest<MembershipStatusDto>;

public class GetMembershipStatusQueryHandler(
    ILoyaltyProgramRepository programRepository,
    ILoyaltyRepository loyaltyRepository,
    IMembershipRepository membershipRepository)
    : IRequestHandler<GetMembershipStatusQuery, MembershipStatusDto>
{
    public async Task<MembershipStatusDto> Handle(GetMembershipStatusQuery request, CancellationToken ct)
    {
        var now = VietnamTime.Now;
        var account = await loyaltyRepository.GetByUserIdAsync(request.UserId, ct);
        var pointBalance = account?.TotalPoints ?? 0;

        var program = await programRepository.GetEffectiveMembershipProgramAsync(now, ct);
        if (program is null)
        {
            return new MembershipStatusDto(
                false, "no_active_program", null, null, 0, null, 0, null, null, null,
                pointBalance, []);
        }

        // Ledger là nguồn sự thật; cache TotalSpend chỉ để đọc nhanh.
        var totalSpend = await membershipRepository.GetTotalSpendByUserAsync(request.UserId, ct);
        if (totalSpend == 0 && account is not null) totalSpend = account.TotalSpend;

        var tier = program.ResolveTier(totalSpend);
        var nextTier = program.Tiers
            .Where(t => t.MinSpend > totalSpend)
            .OrderBy(t => t.MinSpend)
            .FirstOrDefault();

        return new MembershipStatusDto(
            Enabled: true,
            Reason: null,
            TierId: tier?.Id,
            TierName: tier?.Name,
            Level: tier?.Level ?? 0,
            Color: tier?.Color,
            TotalSpend: totalSpend,
            NextTierName: nextTier?.Name,
            NextTierMinSpend: nextTier?.MinSpend,
            SpendToNextTier: nextTier is null ? null : Math.Max(0, nextTier.MinSpend - totalSpend),
            PointBalance: pointBalance,
            Tiers: program.Tiers.OrderBy(t => t.MinSpend).Select(MembershipTierDto.From).ToList());
    }
}
