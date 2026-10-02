using System.Text.Json;
using MediatR;
using SmartShop.Contracts.Events;
using SmartShop.Inventory.Application.Features.Stock.Commands.SetStockLevels;

namespace SmartShop.Inventory.Application.IntegrationEvents;

/// <summary>
/// Áp tồn kho Core đã thay đổi (nhập/hủy phiếu nhập, chỉnh tồn, hoàn hàng) vào Inventory để storefront đọc đúng.
/// Không biết gì về Kafka: consumer đưa vào (topic, payload), class này dịch sang <see cref="SetStockLevelsCommand"/>.
/// Event mang giá trị tuyệt đối và được chống xử lý trùng theo EventId nên nhận lại message vẫn an toàn.
/// </summary>
public class StoreStockSyncEventHandler(ISender sender)
{
    public static IReadOnlyList<string> Topics { get; } = [EventTopics.StoreStockChanged];

    // Core serialize event bằng System.Text.Json mặc định (PascalCase); Web defaults đọc không phân biệt hoa/thường.
    private static readonly JsonSerializerOptions JsonOptions = new(JsonSerializerDefaults.Web);

    /// <exception cref="InvalidIntegrationEventException">Message hỏng — không nên retry.</exception>
    public async Task HandleAsync(string topic, string payload, CancellationToken ct)
    {
        if (topic != EventTopics.StoreStockChanged)
            throw new InvalidIntegrationEventException($"Unexpected topic '{topic}'.");

        var integrationEvent = Deserialize(payload);

        if (integrationEvent.EventId == Guid.Empty)
            throw new InvalidIntegrationEventException($"Event on '{topic}' has an empty EventId.");
        if (integrationEvent.Lines is null || integrationEvent.Lines.Count == 0)
            throw new InvalidIntegrationEventException($"Event on '{topic}' has no lines.");
        if (integrationEvent.Lines.Any(l => l.Quantity < 0 || l.StoreId == Guid.Empty || l.ProductId == Guid.Empty))
            throw new InvalidIntegrationEventException($"Event on '{topic}' has an invalid line.");

        var lines = integrationEvent.Lines
            .Select(l => new SetStockLevelLine(l.StoreId, l.ProductId, l.SizeId, l.Sku, l.Quantity))
            .ToList();

        await sender.Send(new SetStockLevelsCommand(integrationEvent.EventId, lines), ct);
    }

    private static StoreStockChangedIntegrationEvent Deserialize(string payload)
    {
        try
        {
            return JsonSerializer.Deserialize<StoreStockChangedIntegrationEvent>(payload, JsonOptions)
                ?? throw new InvalidIntegrationEventException("Payload for StoreStockChangedIntegrationEvent is null.");
        }
        catch (JsonException ex)
        {
            throw new InvalidIntegrationEventException(
                "Payload for StoreStockChangedIntegrationEvent is not valid JSON.", ex);
        }
    }
}
