namespace SmartShop.Notification.Infrastructure.Email;

internal static class EmailProviderHelper
{
    public static async Task EnsureSuccessAsync(HttpResponseMessage response, string provider, CancellationToken ct)
    {
        if (response.IsSuccessStatusCode) return;

        var error = await response.Content.ReadAsStringAsync(ct);
        throw new HttpRequestException($"Email provider {provider} failed ({(int)response.StatusCode}): {error}");
    }
}
