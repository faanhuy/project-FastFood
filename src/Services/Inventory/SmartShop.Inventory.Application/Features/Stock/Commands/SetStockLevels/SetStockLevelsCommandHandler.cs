using MediatR;
using SmartShop.Inventory.Application.Common;
using SmartShop.Inventory.Application.Common.Interfaces;
using SmartShop.Inventory.Domain.Entities;
using SmartShop.Inventory.Domain.Interfaces;

namespace SmartShop.Inventory.Application.Features.Stock.Commands.SetStockLevels;

public class SetStockLevelsCommandHandler(
    IInventoryItemRepository itemRepository,
    IProcessedIntegrationEventRepository processedRepository,
    IUnitOfWork unitOfWork) : IRequestHandler<SetStockLevelsCommand>
{
    public async Task Handle(SetStockLevelsCommand request, CancellationToken cancellationToken)
    {
        await ConcurrencyRetry.RunAsync(async () =>
        {
            // Event đã áp dụng thì bỏ qua: giá trị tuyệt đối cũ áp lại sau khi có reservation chen giữa sẽ ghi đè sai.
            if (await processedRepository.ExistsAsync(request.EventId, cancellationToken))
                return true;

            foreach (var line in request.Lines)
            {
                var item = await itemRepository.GetByKeyAsync(
                    line.StoreId, line.ProductId, line.SizeId, cancellationToken);

                if (item is null)
                {
                    // Dòng mới tạo ở Core nhưng Inventory chưa có (chưa seed): tạo với tồn 0 rồi đặt đúng mức.
                    item = InventoryItem.Create(line.ProductId, line.StoreId, line.SizeId, line.Sku, 0);
                    item.SetStockLevel(line.Quantity);
                    await itemRepository.AddAsync(item, cancellationToken);
                }
                else
                {
                    item.SetStockLevel(line.Quantity);
                }
            }

            await processedRepository.AddAsync(ProcessedIntegrationEvent.Create(request.EventId), cancellationToken);
            await unitOfWork.SaveChangesAsync(cancellationToken);
            return true;
        });
    }
}
