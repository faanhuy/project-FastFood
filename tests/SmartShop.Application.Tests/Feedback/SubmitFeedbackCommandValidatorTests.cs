using FluentAssertions;
using SmartShop.Application.Features.Feedback;
using SmartShop.Application.Features.Feedback.Commands.SubmitFeedback;
using SmartShop.Domain.Enums;
using Xunit;

namespace SmartShop.Application.Tests.Feedbacks;

public class SubmitFeedbackCommandValidatorTests
{
    private static SubmitFeedbackCommand Command(
        FeedbackSource source = FeedbackSource.Web,
        FeedbackCategory category = FeedbackCategory.GeneralExperience,
        Guid? userId = null,
        string? contactEmail = "user@example.com",
        string message = "Nội dung góp ý đủ dài để hợp lệ.") =>
        new(userId, source, category, null, message, null,
            contactEmail, null, null, null, null);

    [Fact]
    public async Task Validate_WebAnonymousWithEmail_IsValid()
    {
        var result = await new SubmitFeedbackCommandValidator().ValidateAsync(Command());

        result.IsValid.Should().BeTrue();
    }

    [Fact]
    public async Task Validate_AnonymousWithoutEmail_IsInvalid()
    {
        var result = await new SubmitFeedbackCommandValidator()
            .ValidateAsync(Command(contactEmail: null));

        result.IsValid.Should().BeFalse();
        result.Errors.Should().Contain(e => e.ErrorMessage == "validation.feedback_email_required");
    }

    [Fact]
    public async Task Validate_DriverCategoryForWebSource_IsInvalid()
    {
        var result = await new SubmitFeedbackCommandValidator()
            .ValidateAsync(Command(category: FeedbackCategory.Safety));

        result.IsValid.Should().BeFalse();
        result.Errors.Should().Contain(e => e.ErrorMessage == "validation.feedback_category_invalid");
    }

    [Fact]
    public async Task Validate_DriverAppWithoutUser_IsInvalid()
    {
        var result = await new SubmitFeedbackCommandValidator()
            .ValidateAsync(Command(
                source: FeedbackSource.DriverApp,
                category: FeedbackCategory.Safety,
                userId: null));

        result.IsValid.Should().BeFalse();
        result.Errors.Should().Contain(e => e.ErrorMessage == "validation.feedback_login_required");
    }

    [Fact]
    public async Task Validate_TooShortMessage_IsInvalid()
    {
        var result = await new SubmitFeedbackCommandValidator()
            .ValidateAsync(Command(message: "ngắn"));

        result.IsValid.Should().BeFalse();
        result.Errors.Should().Contain(e => e.ErrorMessage == "validation.feedback_message_too_short");
    }

    [Theory]
    [InlineData(FeedbackSource.Web, FeedbackCategory.WebsiteIssue, true)]
    [InlineData(FeedbackSource.Web, FeedbackCategory.Safety, false)]
    [InlineData(FeedbackSource.DriverApp, FeedbackCategory.Safety, true)]
    [InlineData(FeedbackSource.DriverApp, FeedbackCategory.ProductQuality, false)]
    [InlineData(FeedbackSource.Web, FeedbackCategory.Other, true)]
    [InlineData(FeedbackSource.DriverApp, FeedbackCategory.Other, true)]
    public void CategoryRules_MatchesSource(
        FeedbackSource source, FeedbackCategory category, bool expected)
    {
        FeedbackCategoryRules.IsValid(source, category).Should().Be(expected);
    }
}
