namespace SmartShop.Delivery.Domain.Models;

/// <summary>Tổng COD đã thu trong ngày của một tài xế (kết quả job tổng hợp).</summary>
public record CodCollectedByCourier(Guid CourierId, decimal Amount);
