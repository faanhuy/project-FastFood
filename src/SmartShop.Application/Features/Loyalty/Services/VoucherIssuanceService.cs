using SmartShop.Domain.Common.Exceptions;
using SmartShop.Domain.Entities;
using SmartShop.Domain.Enums;
using SmartShop.Domain.Interfaces;

namespace SmartShop.Application.Features.Loyalty.Services;

/// <summary>
/// Phát hành voucher cá nhân: sinh Coupon mã riêng (chủ sở hữu = user) và ghi vào ví.
/// Dùng chung cho điểm danh, vòng quay và admin phát tay.
/// </summary>
public class VoucherIssuanceService(
    ICouponRepository couponRepository,
    IUserRewardRepository userRewardRepository,
    ILoyaltyProgramRepository programRepository)
{
    public async Task<(Coupon Coupon, UserVoucher Voucher)> IssueAsync(
        Guid userId,
        Guid templateId,
        VoucherSourceType sourceType,
        Guid? sourceId,
        DateTime issuedAtUtc,
        CancellationToken ct)
    {
        var template = await programRepository.GetVoucherTemplateByIdAsync(templateId, ct)
            ?? throw new NotFoundException("VoucherTemplate", templateId);

        return await IssueAsync(userId, template, sourceType, sourceId, issuedAtUtc, ct);
    }

    public async Task<(Coupon Coupon, UserVoucher Voucher)> IssueAsync(
        Guid userId,
        VoucherTemplate template,
        VoucherSourceType sourceType,
        Guid? sourceId,
        DateTime issuedAtUtc,
        CancellationToken ct)
    {
        if (!template.IsActive)
            throw new ConflictException("error.voucher_template_inactive", null);

        var expiresAt = issuedAtUtc.AddDays(template.ValidDays);
        var code = await GenerateUniqueCodeAsync(ct);

        var coupon = Coupon.Create(
            code,
            template.DiscountType,
            template.DiscountValue,
            expiresAt,
            maxUsage: 1,
            description: template.Description ?? template.Name,
            minOrderValue: template.MinOrderValue,
            ownerUserId: userId,
            productId: template.ProductId,
            voucherTemplateId: template.Id,
            maxDiscount: template.MaxDiscount);

        await couponRepository.AddAsync(coupon, ct);

        var voucher = UserVoucher.Create(userId, coupon.Id, sourceType, sourceId, issuedAtUtc, expiresAt);
        await userRewardRepository.AddUserVoucherAsync(voucher, ct);

        return (coupon, voucher);
    }

    /// <summary>Voucher 100% cho đúng một món ăn (quà điểm danh/vòng quay).</summary>
    public async Task<(Coupon Coupon, UserVoucher Voucher)> IssueProductVoucherAsync(
        Guid userId,
        Guid productId,
        string label,
        VoucherSourceType sourceType,
        Guid? sourceId,
        DateTime issuedAtUtc,
        int validDays,
        CancellationToken ct)
    {
        var expiresAt = issuedAtUtc.AddDays(validDays);
        var code = await GenerateUniqueCodeAsync(ct);

        var coupon = Coupon.Create(
            code,
            DiscountType.Percentage,
            100,
            expiresAt,
            maxUsage: 1,
            description: label,
            minOrderValue: 0,
            ownerUserId: userId,
            productId: productId);

        await couponRepository.AddAsync(coupon, ct);

        var voucher = UserVoucher.Create(userId, coupon.Id, sourceType, sourceId, issuedAtUtc, expiresAt);
        await userRewardRepository.AddUserVoucherAsync(voucher, ct);

        return (coupon, voucher);
    }

    private async Task<string> GenerateUniqueCodeAsync(CancellationToken ct)
    {
        for (var attempt = 0; attempt < 5; attempt++)
        {
            var code = "VC" + Guid.NewGuid().ToString("N")[..12].ToUpperInvariant();
            if (await couponRepository.GetByCodeAsync(code, ct) is null) return code;
        }

        throw new ConflictException("error.coupon_code_generation_failed", null);
    }
}
