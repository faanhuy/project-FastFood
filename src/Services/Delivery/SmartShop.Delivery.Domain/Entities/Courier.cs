using SmartShop.Delivery.Domain.Common;

namespace SmartShop.Delivery.Domain.Entities;

/// <summary>
/// Hồ sơ tài xế gắn với user (role Courier ở Core). Delivery chỉ giữ bản sao thông tin
/// liên hệ/vận chuyển cần cho điều phối, không quản lý đăng nhập.
/// Một tài xế có thể phục vụ nhiều chi nhánh (bảng nối <see cref="CourierStore"/>).
/// </summary>
public class Courier : BaseAuditableEntity
{
    private readonly List<CourierStore> _stores = new();

    private Courier() { }

    public Guid UserId { get; private set; }
    public string Name { get; private set; } = string.Empty;
    public string Phone { get; private set; } = string.Empty;
    public string? Vehicle { get; private set; }
    public bool IsActive { get; private set; }

    public IReadOnlyCollection<CourierStore> Stores => _stores.AsReadOnly();
    public IReadOnlyCollection<Guid> StoreIds => _stores.Select(s => s.StoreId).ToList();

    /// <summary>Tài xế có được giao hàng cho chi nhánh này không (dùng khi admin gán đơn).</summary>
    public bool Serves(Guid storeId) => _stores.Any(s => s.StoreId == storeId);

    public static Courier Create(
        Guid userId, IEnumerable<Guid> storeIds, string name, string phone, string? vehicle)
    {
        if (userId == Guid.Empty)
            throw new ArgumentException("UserId is required.", nameof(userId));
        ArgumentException.ThrowIfNullOrWhiteSpace(name);
        ArgumentException.ThrowIfNullOrWhiteSpace(phone);

        var courier = new Courier
        {
            UserId = userId,
            Name = name,
            Phone = phone,
            Vehicle = vehicle,
            IsActive = true
        };
        courier.ReplaceStores(storeIds);
        return courier;
    }

    /// <summary>Thay toàn bộ danh sách chi nhánh tài xế phục vụ (phải có ít nhất 1).</summary>
    public void ReplaceStores(IEnumerable<Guid> storeIds)
    {
        var ids = storeIds?.Distinct().ToList() ?? new List<Guid>();
        if (ids.Count == 0)
            throw new ArgumentException("At least one store is required.", nameof(storeIds));
        if (ids.Any(id => id == Guid.Empty))
            throw new ArgumentException("StoreId is required.", nameof(storeIds));

        _stores.Clear();
        _stores.AddRange(ids.Select(id => new CourierStore(Id, id)));
    }
}
