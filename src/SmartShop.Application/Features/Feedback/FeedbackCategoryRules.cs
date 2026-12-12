using SmartShop.Domain.Enums;

namespace SmartShop.Application.Features.Feedback;

public static class FeedbackCategoryRules
{
    private static readonly HashSet<FeedbackCategory> WebCategories =
    [
        FeedbackCategory.GeneralExperience,
        FeedbackCategory.ProductQuality,
        FeedbackCategory.DeliveryExperience,
        FeedbackCategory.Payment,
        FeedbackCategory.WebsiteIssue,
        FeedbackCategory.FeatureRequest,
        FeedbackCategory.Other
    ];

    private static readonly HashSet<FeedbackCategory> DriverCategories =
    [
        FeedbackCategory.AppIssue,
        FeedbackCategory.ShipmentInfo,
        FeedbackCategory.CustomerContact,
        FeedbackCategory.CodPayment,
        FeedbackCategory.Safety,
        FeedbackCategory.WorkingConditions,
        FeedbackCategory.DriverSuggestion,
        FeedbackCategory.Other
    ];

    public static IReadOnlyCollection<FeedbackCategory> For(FeedbackSource source) =>
        source == FeedbackSource.DriverApp ? DriverCategories : WebCategories;

    public static bool IsValid(FeedbackSource source, FeedbackCategory category) =>
        source switch
        {
            FeedbackSource.Web => WebCategories.Contains(category),
            FeedbackSource.DriverApp => DriverCategories.Contains(category),
            _ => false
        };
}
