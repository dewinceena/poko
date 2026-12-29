<#
.SYNOPSIS
  Zero-admin Windows 10/11 installer for Poko (uses the portable .exe — no registry bloat!).

.EXAMPLE
  .\scripts\install-windows.ps1 -Repo "your-name/poko"
  .\scripts\install-windows.ps1 -ExePath ".\release\Poko-0.1.0-windows-portable.exe" -DesktopShortcut
  .\scripts\install-windows.ps1 -Uninstall
#>
param(
  [string]$Repo = $(if ($env:POKO_GITHUB_REPO) { $env:POKO_GITHUB_REPO } else { "dewinceena/poko" }),
  [string]$ExePath = "",
  [switch]$DesktopShortcut,
  [switch]$Uninstall,
  [switch]$Purge
)

$ErrorActionPreference = "Stop"

$InstallDir = Join-Path $env:LOCALAPPDATA "Poko"
$TargetExe  = Join-Path $InstallDir "Poko.exe"
$StartMenuShortcut = Join-Path ([Environment]::GetFolderPath("Programs")) "Poko.lnk"
$DesktopLnk = Join-Path ([Environment]::GetFolderPath("Desktop")) "Poko.lnk"
$UserDataDir = Join-Path $env:APPDATA "poko"

if ($Uninstall) {
  if (Test-Path $StartMenuShortcut) { Remove-Item $StartMenuShortcut -Force }
  if (Test-Path $DesktopLnk) { Remove-Item $DesktopLnk -Force }
  if (Test-Path $InstallDir) { Remove-Item $InstallDir -Recurse -Force }
  if ($Purge -and (Test-Path $UserDataDir)) {
    Remove-Item $UserDataDir -Recurse -Force
    Write-Host "Removed Poko and all saved companions ($UserDataDir)." -ForegroundColor Green
  } else {
    Write-Host "Removed Poko. Your saved companions are kept in $UserDataDir." -ForegroundColor Green
  }
  exit 0
}

New-Item -ItemType Directory -Force -Path $InstallDir | Out-Null

$CopiedLocal = $false

# 1. Explicit -ExePath
if ($ExePath -and (Test-Path $ExePath)) {
  Copy-Item $ExePath $TargetExe -Force
  $CopiedLocal = $true
}
# 2. Auto-detect local release/*.exe
elseif ($PSScriptRoot -and (Test-Path (Join-Path $PSScriptRoot "..\release"))) {
  $LocalExe = Get-ChildItem (Join-Path $PSScriptRoot "..\release") -Filter "*portable*.exe" | Select-Object -First 1
  if ($LocalExe) {
    Write-Host "Found local portable build: $($LocalExe.FullName)" -ForegroundColor Cyan
    Copy-Item $LocalExe.FullName $TargetExe -Force
    $CopiedLocal = $true
  }
}

# 3. Download latest portable .exe from GitHub Releases
if (-not $CopiedLocal) {
  if (-not $Repo) {
    throw "No local portable .exe found. Pass -Repo '<owner/repo>' or -ExePath '<path-to-Poko-portable.exe>'."
  }
  Write-Host "Fetching latest Poko release from https://github.com/$Repo ..." -ForegroundColor Cyan
  $Release = Invoke-RestMethod -Uri "https://api.github.com/repos/$Repo/releases/latest" -Headers @{ "User-Agent" = "Poko-Installer" }
  $Asset = $Release.assets | Where-Object { $_.name -match "portable.*\.exe$" } | Select-Object -First 1
  if (-not $Asset) {
    $Asset = $Release.assets | Where-Object { $_.name -match "\.exe$" } | Select-Object -First 1
  }
  if (-not $Asset) {
    throw "Could not find a Windows .exe asset in the latest release of $Repo."
  }
  Write-Host "Downloading $($Asset.name) ..." -ForegroundColor Cyan
  Invoke-WebRequest -Uri $Asset.browser_download_url -OutFile $TargetExe
}

$WshShell = New-Object -ComObject WScript.Shell
$Shortcut = $WshShell.CreateShortcut($StartMenuShortcut)
$Shortcut.TargetPath = $TargetExe
$Shortcut.WorkingDirectory = $InstallDir
$Shortcut.Description = "Poko — Cozy live desktop companion studio"
$Shortcut.IconLocation = "$TargetExe,0"
$Shortcut.Save()

if ($DesktopShortcut) {
  $DShortcut = $WshShell.CreateShortcut($DesktopLnk)
  $DShortcut.TargetPath = $TargetExe
  $DShortcut.WorkingDirectory = $InstallDir
  $DShortcut.Description = "Poko — Cozy live desktop companion studio"
  $DShortcut.IconLocation = "$TargetExe,0"
  $DShortcut.Save()
}

Write-Host ""
Write-Host "Poko installed cleanly (no admin required)!" -ForegroundColor Green
Write-Host "  App:        $TargetExe"
Write-Host "  Start Menu: $StartMenuShortcut"
if ($DesktopShortcut) {
  Write-Host "  Desktop:    $DesktopLnk"
}
Write-Host "Launch Poko from your Start Menu, or run: `"$TargetExe`""
