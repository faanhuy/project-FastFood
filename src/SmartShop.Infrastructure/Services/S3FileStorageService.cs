using Amazon.Runtime;
using Amazon.S3;
using Amazon.S3.Model;
using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.Logging;
using SmartShop.Application.Common.Interfaces;
using SmartShop.Application.Common.Models;
using SmartShop.Application.Common.Utilities;

namespace SmartShop.Infrastructure.Services;

/// <summary>
/// Lưu file lên S3-compatible storage (Cloudflare R2 Free 10GB, Supabase Storage, MinIO...).
/// Bật qua cấu hình FileStorage:Provider = "R2" hoặc "S3".
/// Trả về URL tuyệt đối; getImageUrl() giữ nguyên URL http(s).
/// </summary>
public class S3FileStorageService(
    IConfiguration configuration,
    ILogger<S3FileStorageService> logger) : IFileStorageService
{
    private readonly IAmazonS3 _client = CreateClient(configuration);
    // R2 không hỗ trợ Streaming SigV4 / CRC32 trailer của AWSSDK.S3 → phải tắt payload signing
    // khi đi HTTPS (xem https://developers.cloudflare.com/r2/examples/aws/aws-sdk-net).
    // AWS SDK chỉ cho phép DisablePayloadSigning với endpoint HTTPS.
    private readonly bool _disablePayloadSigning = IsHttpsEndpoint(configuration);
    private readonly string _bucket = configuration["R2:Bucket"]
        ?? throw new InvalidOperationException("Missing configuration 'R2:Bucket'.");
    private readonly string _publicBaseUrl = (configuration["R2:PublicBaseUrl"]
        ?? throw new InvalidOperationException("Missing configuration 'R2:PublicBaseUrl'.")).TrimEnd('/');

    private static IAmazonS3 CreateClient(IConfiguration configuration)
    {
        var accessKey = configuration["R2:AccessKeyId"]
            ?? throw new InvalidOperationException("Missing configuration 'R2:AccessKeyId'.");
        var secretKey = configuration["R2:SecretAccessKey"]
            ?? throw new InvalidOperationException("Missing configuration 'R2:SecretAccessKey'.");
        var accountId = configuration["R2:AccountId"];
        var endpoint = configuration["R2:Endpoint"]
            ?? (string.IsNullOrWhiteSpace(accountId)
                ? throw new InvalidOperationException("Missing 'R2:Endpoint' or 'R2:AccountId'.")
                : $"https://{accountId}.r2.cloudflarestorage.com");
        var region = configuration["R2:Region"] ?? "auto";
        var forcePathStyle = configuration.GetValue("R2:ForcePathStyle", false);

        return new AmazonS3Client(
            new BasicAWSCredentials(accessKey, secretKey),
            new AmazonS3Config
            {
                ServiceURL = endpoint,
                AuthenticationRegion = region,
                ForcePathStyle = forcePathStyle
            });
    }

    private static bool IsHttpsEndpoint(IConfiguration configuration)
    {
        var accountId = configuration["R2:AccountId"];
        var endpoint = configuration["R2:Endpoint"]
            ?? (string.IsNullOrWhiteSpace(accountId) ? "" : $"https://{accountId}.r2.cloudflarestorage.com");
        return endpoint.StartsWith("https://", StringComparison.OrdinalIgnoreCase);
    }

    public async Task<string> UploadAsync(
        Stream stream,
        string fileName,
        UploadCategory category,
        CancellationToken ct = default)
    {
        var config = UploadCategoryConfigProvider.Get(category);
        var safeFileName = FileSecurityHelper.SanitizeFileName(fileName);
        var key = $"{config.StoragePath}/{safeFileName}";
        var contentType = config.RequireImageOptimization
            ? "image/jpeg"
            : config.AllowedMimeTypes.FirstOrDefault() ?? "application/octet-stream";

        byte[] payload;
        if (config.RequireImageOptimization)
        {
            payload = await LocalFileStorageService.OptimizeImageAsync(stream, config, ct);
        }
        else
        {
            using var buffer = new MemoryStream();
            await stream.CopyToAsync(buffer, ct);
            payload = buffer.ToArray();
        }

        using var content = new MemoryStream(payload);
        await _client.PutObjectAsync(new PutObjectRequest
        {
            BucketName = _bucket,
            Key = key,
            InputStream = content,
            ContentType = contentType,
            AutoCloseStream = false,
            DisablePayloadSigning = _disablePayloadSigning,
            DisableDefaultChecksumValidation = _disablePayloadSigning
        }, ct);

        return $"{_publicBaseUrl}/{key}";
    }

    public async Task DeleteAsync(string storedUrl, UploadCategory category, CancellationToken ct = default)
    {
        try
        {
            var prefix = $"{_publicBaseUrl}/";
            var key = storedUrl.StartsWith(prefix, StringComparison.OrdinalIgnoreCase)
                ? storedUrl[prefix.Length..]
                : storedUrl.TrimStart('/');
            await _client.DeleteObjectAsync(_bucket, key, ct);
        }
        catch (Exception ex)
        {
            logger.LogWarning(ex, "Could not delete S3 object: {StoredUrl}", storedUrl);
        }
    }
}
