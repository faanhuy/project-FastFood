using SmartShop.Delivery.Application.Common.Interfaces;
using SmartShop.Delivery.Domain.Entities;
using SmartShop.Delivery.Domain.Enums;
using SmartShop.Delivery.Domain.Interfaces;

namespace SmartShop.Delivery.Application.Common.Services;

/// <summary>
/// Tổng hợp COD theo ngày: mỗi tài xế có đơn giao xong trong ngày nhận 1 bản ghi đối soát.
/// Chạy lại nhiều lần vẫn an toàn: có rồi thì cập nhật số phải nộp (nếu chưa xác nhận).
/// </summary>
public class CodRemittanceAggregator(
    IShipmentRepository shipmentRepository,
    ICodRemittanceRepository remittanceRepository,
    IUnitOfWork unitOfWork)
{
    public async Task<int> AggregateAsync(DateOnly date, CancellationToken ct = default)
    {
        var collected = await shipmentRepository.GetCodCollectedByCourierAsync(date, ct);
        var changed = 0;

        foreach (var row in collected)
        {
            var existing = await remittanceRepository.GetAsync(row.CourierId, date, ct);

            if (existing is null)
            {
                await remittanceRepository.AddAsync(
                    CodRemittance.Create(row.CourierId, date, row.Amount), ct);
                changed++;
            }
            else if (existing.Status == CodRemittanceStatus.Pending
                     && existing.ExpectedAmount != row.Amount)
            {
                existing.UpdateExpected(row.Amount);
                changed++;
            }
        }

        if (changed > 0)
            await unitOfWork.SaveChangesAsync(ct);

        return changed;
    }
}
