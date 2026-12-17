using FluentAssertions;
using SmartShop.Delivery.Domain.Common.Exceptions;
using Xunit;

namespace SmartShop.Delivery.Tests;

// Placeholder SHIP-01: chỉ chứng minh project test build + chạy được.
// Test nghiệp vụ (Shipment, state transition) thuộc SHIP-02 trở đi.
public class SanityTests
{
    [Fact]
    public void ConflictException_KeepsMessageKey()
    {
        new ConflictException("error.delivery_test", null).MessageKey
            .Should().Be("error.delivery_test");
    }
}
