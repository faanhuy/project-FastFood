using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Logging;
using SmartShop.Application.Interfaces;
using SmartShop.Domain.Common.Exceptions;
using SmartShop.Infrastructure.Data;

namespace SmartShop.Infrastructure.UnitOfWork;

public class UnitOfWork : IUnitOfWork
{
    private readonly ApplicationDbContext _context;
    private readonly ILogger<UnitOfWork> _logger;

    public UnitOfWork(ApplicationDbContext context, ILogger<UnitOfWork> logger)
    {
        _context = context;
        _logger = logger;
    }

    public async Task<int> SaveChangesAsync(CancellationToken ct = default)
    {
        try
        {
            return await _context.SaveChangesAsync(ct);
        }
        catch (DbUpdateConcurrencyException ex)
        {
            // Log rõ entry nào xung đột để debug được (message trả user vẫn giữ nguyên).
            var entries = string.Join(", ", ex.Entries.Select(e =>
                $"{e.Metadata.ClrType.Name}:{e.State}:{string.Join('/', e.Properties.Where(p => p.IsModified).Select(p => p.Metadata.Name))}"));
            _logger.LogWarning(ex, "Concurrency conflict while saving changes. Entries: {Entries}", entries);
            throw new ConcurrencyException("Dữ liệu đã bị thay đổi bởi tiến trình khác.");
        }
    }
}
