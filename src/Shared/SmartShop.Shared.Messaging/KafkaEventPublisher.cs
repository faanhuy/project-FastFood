using System.Diagnostics;
using System.Text;
using Confluent.Kafka;
using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.Logging;

namespace SmartShop.Shared.Messaging;

public class KafkaEventPublisher : IEventPublisher, IAsyncDisposable
{
    private readonly IProducer<string, string> _producer;
    private readonly ILogger<KafkaEventPublisher> _logger;

    public KafkaEventPublisher(IConfiguration configuration, ILogger<KafkaEventPublisher> logger)
    {
        _logger = logger;

        var bootstrapServers = configuration["Kafka:BootstrapServers"] ?? "localhost:9092";
        var config = new ProducerConfig
        {
            BootstrapServers = bootstrapServers,
            Acks = Acks.Leader,
            MessageTimeoutMs = 5000
        };

        _producer = new ProducerBuilder<string, string>(config).Build();
    }

    public async Task PublishAsync(string topic, string key, string payload, CancellationToken ct = default)
    {
        // Correlation id đi kèm message để log ở consumer nối được với producer.
        var correlationId = Guid.NewGuid().ToString("N");
        var headers = new Headers { { "correlation-id", Encoding.UTF8.GetBytes(correlationId) } };
        // Nối trace producer → consumer nếu host đang chạy trong một Activity.
        KafkaTrace.Inject(headers);

        var message = new Message<string, string>
        {
            Key = key,
            Value = payload,
            Headers = headers
        };
        var result = await _producer.ProduceAsync(topic, message, ct);

        _logger.LogInformation(
            "Published event to {Topic} (key={Key}, partition={Partition}, offset={Offset}, correlationId={CorrelationId}, traceId={TraceId})",
            topic, key, result.Partition.Value, result.Offset.Value, correlationId,
            Activity.Current?.TraceId.ToString() ?? "none");
    }

    public ValueTask DisposeAsync()
    {
        _producer.Flush(TimeSpan.FromSeconds(5));
        _producer.Dispose();
        return ValueTask.CompletedTask;
    }
}
