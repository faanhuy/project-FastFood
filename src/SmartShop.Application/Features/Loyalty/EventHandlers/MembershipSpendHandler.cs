using MediatR;
using Microsoft.Extensions.Logging;
using SmartShop.Application.Common.Utilities;
using SmartShop.Application.Interfaces;
using SmartShop.Domain.Entities;
using SmartShop.Domain.Enums;
using SmartShop.Domain.Events;
using SmartShop.Domain.Interfaces;

namespace SmartShop.Application.Features.Loyalty.EventHandlers;

/// <summary>
/// Ghi nhận chi tiêu để tính hạng thành viên:
/// - Đơn Delivered: cộng một lần (idempotent theo OrderId + Earn).
/// - Đơn đã giao bị Returned/Refunded/Cancelled: trừ lại đúng số đã cộng (một lần).
/// </summary>
public class MembershipSpendHandler(
    ILoyaltyRepository loyaltyRepository,
    IMembershipRepository membershipRepository,
    ILoyaltyProgramRepository programRepository,
    IOrderRepository orderRepository,
    IUnitOfWork unitOfWork,
    ILogger<MembershipSpendHandler> logger) : INotificationHandler<OrderStatusChangedEvent>
{
    public async Task Handle(OrderStatusChangedEvent notification, CancellationToken cancellationToken)
    {
        var isDelivered = notification.NewStatus == OrderStatus.Delivered.ToString();
        var isReversal = notification.NewStatus is
            nameof(OrderStatus.Returned) or nameof(OrderStatus.Refunded) or nameof(OrderStatus.Cancelled);

        if (!isDelivered && !isReversal) return;

        var order = await orderRepository.GetByIdAsync(notification.OrderId, cancellationToken);
        if (order is null)
        {
            logger.LogWarning("Order {OrderId} not found for membership spend", notification.OrderId);
            return;
        }

        if (isDelivered)
        {
            var existing = await membershipRepository.GetSpendEntryAsync(
                order.Id, MembershipSpendType.Earn, cancellationToken);
            if (existing is not null) return;

            await ApplyAsync(order, order.TotalAmount, MembershipSpendType.Earn, cancellationToken);
            return;
        }

        var earned = await membershipRepository.GetEarnedSpendByOrderAsync(order.Id, cancellationToken);
        if (earned <= 0) return;

        var alreadyReversed = await membershipRepository.GetSpendEntryAsync(
            order.Id, MembershipSpendType.Reverse, cancellationToken);
        if (alreadyReversed is not null) return;

        await ApplyAsync(order, -earned, MembershipSpendType.Reverse, cancellationToken);
    }

    private async Task ApplyAsync(
        Order order,
        decimal signedAmount,
        MembershipSpendType type,
        CancellationToken ct)
    {
        var account = await loyaltyRepository.GetByUserIdAsync(order.UserId, ct);
        if (account is null)
        {
            account = LoyaltyAccount.Create(order.UserId);
            await loyaltyRepository.AddAsync(account, ct);
        }

        var program = await programRepository.GetEffectiveMembershipProgramAsync(VietnamTime.Now, ct);
        var tierBeforeId = account.MembershipTierId ?? program?.ResolveTier(account.TotalSpend)?.Id;

        if (type == MembershipSpendType.Earn) account.AddSpend(signedAmount);
        else account.ReverseSpend(Math.Abs(signedAmount));

        var tierAfter = program?.ResolveTier(account.TotalSpend);
        account.SetMembershipTier(tierAfter?.Id, tierAfter?.Level ?? 0);

        var entry = MembershipSpendEntry.Create(
            order.UserId, order.Id, signedAmount, type, tierBeforeId, tierAfter?.Id);
        await membershipRepository.AddSpendEntryAsync(entry, ct);

        await unitOfWork.SaveChangesAsync(ct);

        logger.LogInformation(
            "Membership spend {Type} {Amount} for user {UserId} from order {OrderId}",
            type, signedAmount, order.UserId, order.Id);
    }
}
