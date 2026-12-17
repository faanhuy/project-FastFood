using FluentAssertions;
using Microsoft.EntityFrameworkCore;
using SmartShop.Domain.Entities;
using SmartShop.Infrastructure.Data;
using Xunit;

namespace SmartShop.Application.Tests.Reviews;

public class ReviewImageModelTests
{
    [Fact]
    public void ReviewImage_HasSingleReviewRelationship_WithoutShadowForeignKey()
    {
        var options = new DbContextOptionsBuilder<ApplicationDbContext>()
            .UseInMemoryDatabase($"review-model-{Guid.NewGuid()}")
            .Options;

        using var db = new ApplicationDbContext(options);
        var entity = db.Model.FindEntityType(typeof(ReviewImage))!;

        entity.GetProperties().Select(p => p.Name).Should().NotContain("ReviewId1");

        var reviewForeignKeys = entity.GetForeignKeys()
            .Where(fk => fk.PrincipalEntityType.ClrType == typeof(Review))
            .ToList();

        reviewForeignKeys.Should().ContainSingle();
        reviewForeignKeys[0].Properties.Select(p => p.Name).Should().Equal(nameof(ReviewImage.ReviewId));
    }
}
