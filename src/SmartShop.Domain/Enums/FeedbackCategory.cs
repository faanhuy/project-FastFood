namespace SmartShop.Domain.Enums;

public enum FeedbackCategory
{
    // Web storefront
    GeneralExperience = 0,
    ProductQuality = 1,
    DeliveryExperience = 2,
    Payment = 3,
    WebsiteIssue = 4,
    FeatureRequest = 5,

    // Driver app
    AppIssue = 10,
    ShipmentInfo = 11,
    CustomerContact = 12,
    CodPayment = 13,
    Safety = 14,
    WorkingConditions = 15,
    DriverSuggestion = 16,

    // Dùng chung
    Other = 99
}
