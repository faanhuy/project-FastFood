using Microsoft.EntityFrameworkCore;
using SmartShop.Delivery.Domain.Entities;
using SmartShop.Delivery.Domain.Enums;
using SmartShop.Delivery.Domain.Interfaces;
using SmartShop.Delivery.Domain.Models;
using SmartShop.Delivery.Infrastructure.Persistence;

namespace SmartShop.Delivery.Infrastructure.Repositories;

public class ShipmentRepository(DeliveryDbContext context) : IShipmentRepository
{
    // Chỉ đọc để hiển thị → AsNoTracking, không giữ entity trong change tracker.
    public Task<Shipment?> GetByOrderIdAsync(Guid orderId, CancellationToken ct = default)
        => context.Shipments
            .AsNoTracking()
            .FirstOrDefaultAsync(s => s.OrderId == orderId, ct);

    // Tracking: command đổi trạng thái trên entity này rồi SaveChanges, không được AsNoTracking.
    public Task<Shipment?> GetByIdAsync(Guid id, CancellationToken ct = default)
        => context.Shipments.FirstOrDefaultAsync(s => s.Id == id, ct);

    public async Task AddAsync(Shipment shipment, CancellationToken ct = default)
        => await context.Shipments.AddAsync(shipment, ct);

    public async Task<(List<Shipment> Items, int TotalCount)> SearchAsync(
        ShipmentSearchFilter filter,
        CancellationToken ct = default)
    {
        var query = ApplyFilters(context.Shipments.AsNoTracking(), filter);

        // Đơn quá hạn điều phối: đơn cũ nhất phải lên đầu để xử lý trước.
        if (filter.StaleOnly)
        {
            var totalCount = await query.CountAsync(ct);
            var items = await query
                .OrderBy(s => s.CreatedAt)
                .Skip(filter.Skip)
                .Take(filter.Take)
                .ToListAsync(ct);
            return (items, totalCount);
        }

        return await ToPagedListAsync(query, filter.Skip, filter.Take, ct);
    }

    private static IQueryable<Shipment> ApplyFilters(
        IQueryable<Shipment> query,
        ShipmentSearchFilter filter)
    {
        if (filter.Status.HasValue)
            query = query.Where(s => s.Status == filter.Status.Value);

        if (filter.StoreId.HasValue)
            query = query.Where(s => s.StoreId == filter.StoreId.Value);

        // Chỉ đơn chưa có tài xế (CourierId null) khi điều phối cần gán.
        // Đơn đã huỷ không còn gì để gán nên không hiện trong danh sách này.
        if (filter.UnassignedOnly)
            query = query.Where(s => s.CourierId == null && s.Status != ShipmentStatus.Cancelled);

        if (filter.Date.HasValue)
        {
            // Khoảng nửa mở [00:00, 24:00) UTC thay vì so theo DateOf → đúng ngữ nghĩa ngày
            // và thân thiện với index (dùng được nếu sau này thêm index CreatedAt).
            // CreatedAt lưu UTC (xem DeliveryDbContext.SaveChangesAsync).
            var from = filter.Date.Value.ToDateTime(TimeOnly.MinValue, DateTimeKind.Utc);
            var to = from.AddDays(1);
            query = query.Where(s => s.CreatedAt >= from && s.CreatedAt < to);
        }

        if (filter.StaleOnly)
        {
            var cutoff = DateTime.UtcNow.AddMinutes(-filter.SlaMinutes);
            query = query.Where(s =>
                s.Status == ShipmentStatus.Pending &&
                s.CourierId == null &&
                s.CreatedAt <= cutoff);
        }

        return query;
    }

    // Đếm TRƯỚC khi Skip/Take, cùng filter với trang dữ liệu.
    private static async Task<(List<Shipment> Items, int TotalCount)> ToPagedListAsync(
        IQueryable<Shipment> query,
        int skip,
        int take,
        CancellationToken ct)
    {
        var totalCount = await query.CountAsync(ct);

        var items = await query
            .OrderByDescending(s => s.CreatedAt)
            .Skip(skip)
            .Take(take)
            .ToListAsync(ct);

        return (items, totalCount);
    }

    public async Task<(List<Shipment> Items, int TotalCount)> SearchByCourierAsync(
        Guid courierId,
        ShipmentStatus? status,
        bool activeOnly,
        int skip,
        int take,
        CancellationToken ct = default)
    {
        var query = context.Shipments
            .AsNoTracking()
            .Where(s => s.CourierId == courierId);

        if (status.HasValue)
            query = query.Where(s => s.Status == status.Value);

        if (activeOnly)
            query = query.Where(s => ActiveStatuses.Contains(s.Status));

        return await ToPagedListAsync(query, skip, take, ct);
    }

    // Đơn còn việc với tài xế: đã nhận, đã lấy hàng hoặc đang giao.
    private static readonly ShipmentStatus[] ActiveStatuses =
    [
        ShipmentStatus.Assigned,
        ShipmentStatus.PickedUp,
        ShipmentStatus.OutForDelivery
    ];

    public async Task<List<CodCollectedByCourier>> GetCodCollectedByCourierAsync(
        DateOnly date,
        CancellationToken ct = default)
    {
        // Nửa mở [00:00, 24:00) UTC, cùng quy ước với filter ngày của SearchAsync.
        var from = date.ToDateTime(TimeOnly.MinValue, DateTimeKind.Utc);
        var to = from.AddDays(1);

        return await context.Shipments
            .AsNoTracking()
            .Where(s => s.Status == ShipmentStatus.Delivered
                        && s.DeliveredAt >= from && s.DeliveredAt < to
                        && s.CourierId != null
                        && s.CodCollected > 0)
            .GroupBy(s => s.CourierId!.Value)
            .Select(g => new CodCollectedByCourier(g.Key, g.Sum(s => s.CodCollected)))
            .ToListAsync(ct);
    }

    public async Task<List<Shipment>> GetStaleUnassignedAsync(
        DateTime cutoff, int take, CancellationToken ct = default)
    {
        return await context.Shipments
            .Where(s => s.Status == ShipmentStatus.Pending
                        && s.CourierId == null
                        && s.CreatedAt <= cutoff)
            .OrderBy(s => s.CreatedAt)
            .Take(take)
            .ToListAsync(ct);
    }

    public async Task<(List<Shipment> Items, int TotalCount)> SearchAvailableForCourierAsync(
        IReadOnlyCollection<Guid> storeIds,
        DateTime createdAfter,
        int skip,
        int take,
        CancellationToken ct = default)
    {
        if (storeIds.Count == 0)
            return (new List<Shipment>(), 0);

        var storeList = storeIds.ToList();
        var query = context.Shipments
            .AsNoTracking()
            .Where(s => s.Status == ShipmentStatus.Pending
                        && s.CourierId == null
                        && storeList.Contains(s.StoreId)
                        && s.CreatedAt > createdAfter);

        var totalCount = await query.CountAsync(ct);
        var items = await query
            .OrderBy(s => s.CreatedAt)
            .Skip(skip)
            .Take(take)
            .ToListAsync(ct);

        return (items, totalCount);
    }

    public Task<int> CountActiveByCourierAsync(Guid courierId, CancellationToken ct = default)
        => context.Shipments.CountAsync(
            s => s.CourierId == courierId && ActiveStatuses.Contains(s.Status), ct);

    public async Task<DispatchSummaryCounts> GetDispatchSummaryAsync(
        DateTime now,
        int slaMinutes,
        int nearDeadlineMinutes,
        Guid? storeId,
        int alertLimit,
        CancellationToken ct = default)
    {
        var query = context.Shipments
            .AsNoTracking()
            .Where(s => s.Status == ShipmentStatus.Pending && s.CourierId == null);

        if (storeId.HasValue)
            query = query.Where(s => s.StoreId == storeId.Value);

        var nearCutoff = now.AddMinutes(-nearDeadlineMinutes);
        var overdueCutoff = now.AddMinutes(-slaMinutes);

        var unassigned = await query.CountAsync(ct);
        var nearDeadline = await query
            .Where(s => s.CreatedAt <= nearCutoff && s.CreatedAt > overdueCutoff)
            .CountAsync(ct);
        var overdue = await query
            .Where(s => s.CreatedAt <= overdueCutoff)
            .CountAsync(ct);

        var oldestCreatedAt = await query
            .OrderBy(s => s.CreatedAt)
            .Select(s => (DateTime?)s.CreatedAt)
            .FirstOrDefaultAsync(ct);

        var alertRows = await query
            .Where(s => s.CreatedAt <= nearCutoff)
            .OrderBy(s => s.CreatedAt)
            .Take(alertLimit)
            .Select(s => new { s.Id, s.Code, s.CreatedAt })
            .ToListAsync(ct);

        var alerts = alertRows
            .Select(s =>
            {
                var waiting = (int)Math.Max(0, (now - s.CreatedAt).TotalMinutes);
                return new DispatchAlertItem(
                    s.Id, s.Code, waiting, waiting >= slaMinutes ? "overdue" : "near");
            })
            .ToList();

        int? oldestWaiting = oldestCreatedAt.HasValue
            ? (int)Math.Max(0, (now - oldestCreatedAt.Value).TotalMinutes)
            : null;

        return new DispatchSummaryCounts(
            unassigned, nearDeadline, overdue, oldestWaiting, alerts);
    }
}
