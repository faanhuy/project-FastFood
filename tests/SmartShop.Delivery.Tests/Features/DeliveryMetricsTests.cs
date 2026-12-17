using FluentAssertions;
using SmartShop.Delivery.Application.Common.Metrics;
using Xunit;

namespace SmartShop.Delivery.Tests.Features;

public class DeliveryMetricsTests
{
    [Fact]
    public void ObserveOrderReadyDuration_ExportsCumulativeHistogram()
    {
        var metrics = new DeliveryMetrics();

        metrics.ObserveOrderReadyDuration(TimeSpan.FromMilliseconds(3));
        metrics.ObserveOrderReadyDuration(TimeSpan.FromMilliseconds(30));
        metrics.ObserveOrderReadyDuration(TimeSpan.FromMilliseconds(300));

        var text = metrics.ToPrometheusText();

        text.Should().Contain("delivery_order_ready_duration_seconds_count 3");
        text.Should().Contain("delivery_order_ready_duration_seconds_bucket{le=\"0.005\"} 1");
        text.Should().Contain("delivery_order_ready_duration_seconds_bucket{le=\"0.05\"} 2");
        text.Should().Contain("delivery_order_ready_duration_seconds_bucket{le=\"+Inf\"} 3");
        text.Should().Contain("delivery_order_ready_duration_seconds_sum 0.333");
    }

    [Fact]
    public void ObserveOrderReadyDuration_SlowerThanLastBucket_CountsOnlyInInf()
    {
        var metrics = new DeliveryMetrics();

        metrics.ObserveOrderReadyDuration(TimeSpan.FromSeconds(30));

        var text = metrics.ToPrometheusText();

        text.Should().Contain("delivery_order_ready_duration_seconds_bucket{le=\"10\"} 0");
        text.Should().Contain("delivery_order_ready_duration_seconds_bucket{le=\"+Inf\"} 1");
        text.Should().Contain("delivery_order_ready_duration_seconds_count 1");
    }
}
