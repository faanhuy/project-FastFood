using Microsoft.AspNetCore.Hosting;
using Microsoft.Extensions.Logging;
using SkiaSharp;
using SmartShop.Application.Common.Interfaces;
using SmartShop.Application.Common.Models;
using SmartShop.Application.Common.Utilities;
using SmartShop.Domain.Interfaces;

namespace SmartShop.Infrastructure.Services;

public class LocalFileStorageService(
    IWebHostEnvironment env,
    IAppSettingRepository appSettingRepository,
    ILogger<LocalFileStorageService> logger
) : IFileStorageService
{
    private readonly string _fallbackBasePath = Path.Combine(env.WebRootPath, "uploads");
    private const string FallbackUrlPrefix = "/uploads";

    private const int JpegQuality = 85;

    // Linear + mipmap: chất lượng downscale cao, tương đương mặc định của thư viện ảnh trước đó
    private static readonly SKSamplingOptions ResamplingOptions =
        new(SKFilterMode.Linear, SKMipmapMode.Linear);

    public async Task<string> UploadAsync(
        Stream stream,
        string fileName,
        UploadCategory category,
        CancellationToken ct = default)
    {
        var basePath  = await ResolveBasePathAsync(ct);
        var urlPrefix = await ResolveUrlPrefixAsync(ct);

        var config = UploadCategoryConfigProvider.Get(category);
        var categoryDir = Path.Combine(basePath, config.StoragePath);
        Directory.CreateDirectory(categoryDir);

        var safeFileName = FileSecurityHelper.SanitizeFileName(fileName);
        var filePath = Path.Combine(categoryDir, safeFileName);

        if (config.RequireImageOptimization)
        {
            var optimized = await OptimizeImageAsync(stream, config, ct);
            await System.IO.File.WriteAllBytesAsync(filePath, optimized, ct);
        }
        else
        {
            await using var fileStream = System.IO.File.Create(filePath);
            await stream.CopyToAsync(fileStream, ct);
        }

        return $"{urlPrefix}/{config.StoragePath}/{safeFileName}";
    }

    public async Task DeleteAsync(string storedUrl, UploadCategory category, CancellationToken ct = default)
    {
        try
        {
            var basePath  = await ResolveBasePathAsync(ct);
            var urlPrefix = await ResolveUrlPrefixAsync(ct);

            // storedUrl là relative: /images/products/xxx.jpg
            var subPath = storedUrl.StartsWith(urlPrefix)
                ? storedUrl[urlPrefix.Length..].TrimStart('/')
                : storedUrl.TrimStart('/');
            var fullPath = Path.Combine(basePath, subPath.Replace('/', Path.DirectorySeparatorChar));

            if (System.IO.File.Exists(fullPath))
                System.IO.File.Delete(fullPath);
        }
        catch (Exception ex)
        {
            logger.LogWarning(ex, "Could not delete file: {Url}", storedUrl);
        }
    }

    private async Task<string> ResolveBasePathAsync(CancellationToken ct)
    {
        var value = await appSettingRepository.GetStringAsync("FileStorage:LocalBasePath", "", ct);
        return string.IsNullOrWhiteSpace(value) ? _fallbackBasePath : value;
    }

    private async Task<string> ResolveUrlPrefixAsync(CancellationToken ct)
    {
        var value = await appSettingRepository.GetStringAsync("FileStorage:LocalUrlPrefix", "", ct);
        return string.IsNullOrWhiteSpace(value) ? FallbackUrlPrefix : value;
    }

    /// <summary>Resize/nén ảnh theo cấu hình category; dùng chung cho Local và S3/R2 storage.</summary>
    internal static async Task<byte[]> OptimizeImageAsync(
        Stream source,
        UploadCategoryConfig config,
        CancellationToken ct)
    {
        // SkiaSharp decode là đồng bộ và cần stream seek được → đọc hết upload vào buffer trước
        source.Position = 0;
        using var buffer = new MemoryStream();
        await source.CopyToAsync(buffer, ct);
        buffer.Position = 0;

        ct.ThrowIfCancellationRequested();

        using var original = SKBitmap.Decode(buffer)
            ?? throw new InvalidOperationException("Unsupported or corrupt image file.");

        using var resized = config.ResizeWidth.HasValue
            ? ResizeImage(original, config.ResizeWidth.Value, config.ResizeHeight ?? 0)
            : null;

        var output = resized ?? original;

        // Luôn lưu JPEG quality 85 để tiết kiệm dung lượng
        using var image = SKImage.FromBitmap(output);
        using var data = image.Encode(SKEncodedImageFormat.Jpeg, JpegQuality);

        return data.ToArray();
    }

    // Tái hiện hành vi resize của thư viện ảnh trước:
    //  - có cả width & height → crop: phủ kín khung rồi cắt giữa về đúng width×height (phóng to nếu ảnh nhỏ hơn)
    //  - chỉ có width         → giữ nguyên tỉ lệ theo chiều rộng, KHÔNG phóng to ảnh đã nhỏ hơn
    private static SKBitmap ResizeImage(SKBitmap source, int targetWidth, int targetHeight)
        => targetHeight > 0
            ? ResizeCrop(source, targetWidth, targetHeight)
            : ResizeToWidth(source, targetWidth);

    private static SKBitmap ResizeToWidth(SKBitmap source, int targetWidth)
    {
        // Ảnh đã hẹp hơn mức tối đa → không phóng to để tránh làm mờ
        if (source.Width <= targetWidth)
            return source.Copy();

        var ratio = (double)targetWidth / source.Width;
        var height = Math.Max(1, (int)Math.Round(source.Height * ratio));

        return source.Resize(new SKImageInfo(targetWidth, height), ResamplingOptions)
            ?? throw new InvalidOperationException("Image resize failed.");
    }

    private static SKBitmap ResizeCrop(SKBitmap source, int targetWidth, int targetHeight)
    {
        // Scale sao cho ảnh phủ kín khung mục tiêu, phần thừa sẽ bị cắt giữa
        var scale = Math.Max((double)targetWidth / source.Width, (double)targetHeight / source.Height);
        var scaledWidth  = Math.Max(1, (int)Math.Round(source.Width * scale));
        var scaledHeight = Math.Max(1, (int)Math.Round(source.Height * scale));

        using var scaled = source.Resize(new SKImageInfo(scaledWidth, scaledHeight), ResamplingOptions)
            ?? throw new InvalidOperationException("Image resize failed.");

        var cropLeft = (scaledWidth - targetWidth) / 2f;
        var cropTop  = (scaledHeight - targetHeight) / 2f;

        var result = new SKBitmap(targetWidth, targetHeight);
        using (var canvas = new SKCanvas(result))
        {
            // JPEG không có alpha → nền trắng cho vùng trong suốt (nếu nguồn là PNG/WebP)
            canvas.Clear(SKColors.White);
            canvas.DrawBitmap(scaled, -cropLeft, -cropTop);
            canvas.Flush();
        }

        return result;
    }
}
