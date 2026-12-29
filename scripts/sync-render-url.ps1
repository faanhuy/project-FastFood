#Requires -Version 5.1
<#
.SYNOPSIS
    Cập nhật host Render Free (smartshop-core.onrender.com) vào cấu hình Vercel rewrite.

.DESCRIPTION
    Phương án C: frontend Vercel Free gọi /api cùng origin → Vercel rewrite sang API Render.
    Chỉ cần chạy lại script này khi đổi tên/service Render hoặc đổi origin Vercel.

.EXAMPLE
    .\scripts\sync-render-url.ps1 https://smartshop-core.onrender.com
#>
[CmdletBinding()]
param(
    [Parameter(Mandatory = $true, Position = 0)]
    [string] $RenderUrl,

    [string] $VercelOrigin = 'https://smartshop-faanhuy.vercel.app'
)

$ErrorActionPreference = 'Stop'
try { [Console]::OutputEncoding = [Text.Encoding]::UTF8 } catch { }
$root = Split-Path -Parent $PSScriptRoot

$normalized = $RenderUrl.Trim().TrimEnd('/')
if ($normalized -notmatch '^https?://') { $normalized = "https://$normalized" }
$hostName = ($normalized -replace '^https?://', '') -replace '/.*$', ''
if ($hostName -notmatch '^[a-zA-Z0-9_-]+\.onrender\.com$') {
    throw "RenderUrl phải là host *.onrender.com (nhận được: $hostName)"
}
$vercel = $VercelOrigin.Trim().TrimEnd('/')

# 1) Thay origin đích trong vercel.json (placeholder hoặc Render host cũ)
$vercelJsonPath = Join-Path $root 'smartshop-frontend/vercel.json'
$content = [IO.File]::ReadAllText($vercelJsonPath)
$pattern = 'https://[^/"\s]+\.onrender\.com'
if ($content -notmatch $pattern) {
    throw "Không tìm thấy destination onrender.com trong $vercelJsonPath"
}
$updated = [Regex]::Replace($content, $pattern, "https://$hostName")
[IO.File]::WriteAllText($vercelJsonPath, $updated, (New-Object Text.UTF8Encoding($false)))
Write-Host "OK  vercel.json -> https://$hostName" -ForegroundColor Green

# 2) .env.local dev đi cùng origin Vercel
$envPath = Join-Path $root 'smartshop-frontend/.env.local'
if (Test-Path $envPath) {
    $envContent = [IO.File]::ReadAllText($envPath)
    $lines = @($envContent -split "`r?`n" | Where-Object { $_ -notmatch '^\s*VITE_API_URL=' })
    $envUpdated = (($lines -join "`n").TrimEnd() + "`nVITE_API_URL=$vercel/api`n")
    [IO.File]::WriteAllText($envPath, $envUpdated, (New-Object Text.UTF8Encoding($false)))
    Write-Host "OK  .env.local   -> $vercel/api" -ForegroundColor Green
}

# 3) Đảm bảo origin Vercel nằm trong CORS của WebAPI dev (file local, gitignored)
$corsPath = Join-Path $root 'src/SmartShop.WebAPI/appsettings.Development.json'
if (Test-Path $corsPath) {
    $corsContent = [IO.File]::ReadAllText($corsPath)
    $corsUpdated = [Regex]::Replace($corsContent, '("AllowedOrigins"\s*:\s*")([^"]*)(")', {
        param($m)
        $origins = $m.Groups[2].Value.Split(',', [StringSplitOptions]::RemoveEmptyEntries) |
            ForEach-Object { $_.Trim() }
        if ($origins -notcontains $vercel) { $origins += $vercel }
        $m.Groups[1].Value + ($origins -join ',') + $m.Groups[3].Value
    })
    if ($corsUpdated -ne $corsContent) {
        [IO.File]::WriteAllText($corsPath, $corsUpdated, (New-Object Text.UTF8Encoding($false)))
    }
    Write-Host "OK  CORS         -> có $vercel" -ForegroundColor Green
}

Write-Host ""
Write-Host "Tiếp theo: commit + push vercel.json để Vercel deploy lại:" -ForegroundColor Cyan
Write-Host "  git add smartshop-frontend/vercel.json" -ForegroundColor DarkGray
Write-Host "  git commit -m `"chore: update render api host`"" -ForegroundColor DarkGray
Write-Host "  git push" -ForegroundColor DarkGray
