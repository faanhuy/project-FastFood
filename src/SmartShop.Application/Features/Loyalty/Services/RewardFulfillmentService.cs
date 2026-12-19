using SmartShop.Domain.Entities;
using SmartShop.Domain.Enums;
using SmartShop.Domain.Interfaces;

namespace SmartShop.Application.Features.Loyalty.Services;

public record RewardGrantResult(
    decimal Points,
    int SpinTickets,
    Guid? VoucherId,
    string? VoucherCode,
    Guid? PointTransactionId);

/// <summary>
/// Cấp quà dùng chung cho điểm danh và vòng quay: điểm, vé, voucher, món ăn.
/// Không gọi SaveChanges; handler gom mọi thay đổi vào một transaction.
/// </summary>
public class RewardFulfillmentService(
    ILoyaltyRepository loyaltyRepository,
    IUserRewardRepository userRewardRepository,
    VoucherIssuanceService voucherIssuanceService,
    IAppSettingRepository appSettingRepository)
{
    private const int DefaultValidDays = 30;

    public async Task<RewardGrantResult> GrantAsync(
        LoyaltyAccount account,
        RewardType rewardType,
        decimal points,
        int spinTickets,
        Guid? voucherTemplateId,
        Guid? productId,
        int quantity,
        string label,
        VoucherSourceType voucherSource,
        SpinTicketSourceType ticketSource,
        Guid sourceId,
        bool isSpin,
        DateTime nowVn,
        DateTime nowUtc,
        CancellationToken ct,
        Guid? ticketProgramId = null)
    {
        var result = new RewardGrantResult(0, 0, null, null, null);

        switch (rewardType)
        {
            case RewardType.Points when points > 0:
            {
                var transaction = isSpin
                    ? account.EarnSpinPoints(points, sourceId, $"Spin reward {sourceId:N}")
                    : account.EarnCheckInPoints(points, sourceId, $"Check-in reward {sourceId:N}");
                await loyaltyRepository.AddTransactionAsync(transaction, ct);
                result = result with { Points = points, PointTransactionId = transaction.Id };
                break;
            }

            case RewardType.SpinTicket when spinTickets > 0:
            {
                var validDays = await GetValidDaysAsync(ct);
                var lot = SpinTicketLot.Create(
                    account.UserId,
                    spinTickets * Math.Max(1, quantity),
                    ticketSource,
                    sourceId,
                    nowVn.AddDays(validDays),
                    ticketProgramId);
                await userRewardRepository.AddTicketLotAsync(lot, ct);
                result = result with { SpinTickets = lot.Quantity };
                break;
            }

            case RewardType.Voucher when voucherTemplateId.HasValue:
            {
                var (coupon, voucher) = await voucherIssuanceService.IssueAsync(
                    account.UserId, voucherTemplateId.Value, voucherSource, sourceId, nowUtc, ct);
                result = result with { VoucherId = voucher.Id, VoucherCode = coupon.Code };
                break;
            }

            case RewardType.Product when productId.HasValue:
            case RewardType.Combo when productId.HasValue:
            {
                var validDays = await GetValidDaysAsync(ct);
                var (coupon, voucher) = await voucherIssuanceService.IssueProductVoucherAsync(
                    account.UserId, productId!.Value, label, voucherSource, sourceId, nowUtc, validDays, ct);
                result = result with { VoucherId = voucher.Id, VoucherCode = coupon.Code };
                break;
            }
        }

        return result;
    }

    private async Task<int> GetValidDaysAsync(CancellationToken ct)
    {
        var days = (int)await appSettingRepository.GetDoubleAsync("Loyalty:TicketValidDays", DefaultValidDays, ct);
        return days > 0 ? days : DefaultValidDays;
    }
}
