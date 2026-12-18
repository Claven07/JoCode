[CmdletBinding()]
param(
  [string]$InstallDir = "",
  [string]$MetadataDir = "",
  [string]$UserPathFile = "",
  [switch]$DryRun
)

$ErrorActionPreference = "Stop"
Set-StrictMode -Version Latest

$KnownManagedFiles = @("jocode.exe", "LICENSE", "THIRD_PARTY_NOTICES.txt", "README.txt")
$Utf8NoBom = New-Object System.Text.UTF8Encoding($false)

function Normalize-DirPath {
  param([string]$Value)
  if ([string]::IsNullOrWhiteSpace($Value)) { return "" }
  $full = [System.IO.Path]::GetFullPath($Value.Trim())
  $root = [System.IO.Path]::GetPathRoot($full)
  if ($root -and [string]::Equals($full, $root, [System.StringComparison]::OrdinalIgnoreCase)) {
    return $full
  }
  return $full.TrimEnd('\', '/')
}

function Read-Utf8Text {
  param([string]$Path)
  return [System.IO.File]::ReadAllText($Path, [System.Text.Encoding]::UTF8)
}

function Write-Utf8Text {
  param([string]$Path, [string]$Content)
  [System.IO.File]::WriteAllText($Path, $Content, $Utf8NoBom)
}

function Read-UserPathEntries {
  param([string]$OverrideFile)
  $raw = if (-not [string]::IsNullOrWhiteSpace($OverrideFile)) {
    if (Test-Path -LiteralPath $OverrideFile -PathType Leaf) { Read-Utf8Text -Path $OverrideFile } else { "" }
  } else {
    $val = [Environment]::GetEnvironmentVariable("Path", "User")
    if ($null -eq $val) { "" } else { $val }
  }
  $list = New-Object System.Collections.Generic.List[string]
  foreach ($part in ($raw -split ';')) {
    $item = $part.Trim()
    if (-not [string]::IsNullOrWhiteSpace($item)) {
      $list.Add($item)
    }
  }
  return ,$list.ToArray()
}

function Write-UserPathEntries {
  param([string[]]$Entries, [string]$OverrideFile)
  $joined = ($Entries | Where-Object { -not [string]::IsNullOrWhiteSpace($_) }) -join ";"
  if (-not [string]::IsNullOrWhiteSpace($OverrideFile)) {
    Write-Utf8Text -Path $OverrideFile -Content $joined
    return
  }
  [Environment]::SetEnvironmentVariable("Path", $joined, "User")
}

if ([string]::IsNullOrWhiteSpace($MetadataDir)) {
  if (-not [string]::IsNullOrWhiteSpace($env:JOCODE_INSTALL_METADATA_DIR)) {
    $MetadataDir = $env:JOCODE_INSTALL_METADATA_DIR
  } else {
    if ([string]::IsNullOrWhiteSpace($env:LOCALAPPDATA)) {
      throw "LOCALAPPDATA is not set; pass -MetadataDir explicitly."
    }
    $MetadataDir = Join-Path $env:LOCALAPPDATA "JoCode"
  }
}
$resolvedMetadataDir = Normalize-DirPath -Value $MetadataDir
$manifestPath = Join-Path $resolvedMetadataDir "install.json"

if ([string]::IsNullOrWhiteSpace($UserPathFile) -and -not [string]::IsNullOrWhiteSpace($env:JOCODE_USER_PATH_FILE)) {
  $UserPathFile = $env:JOCODE_USER_PATH_FILE
}

$manifest = $null
if (Test-Path -LiteralPath $manifestPath -PathType Leaf) {
  try {
    $manifest = (Read-Utf8Text -Path $manifestPath) | ConvertFrom-Json
  } catch {
    Write-Warning ("Ignoring unreadable installation manifest at {0}: {1}" -f $manifestPath, $_.Exception.Message)
    $manifest = $null
  }
}

function Has-JsonProp {
  param($Object, [string]$Name)
  return ($null -ne $Object -and $null -ne $Object.PSObject.Properties[$Name])
}

if ([string]::IsNullOrWhiteSpace($InstallDir)) {
  if ((Has-JsonProp $manifest 'installDir') -and -not [string]::IsNullOrWhiteSpace([string]$manifest.installDir)) {
    $InstallDir = [string]$manifest.installDir
  } else {
    if ([string]::IsNullOrWhiteSpace($env:LOCALAPPDATA)) {
      throw "LOCALAPPDATA is not set and no install.json was found; pass -InstallDir explicitly."
    }
    $InstallDir = Join-Path $env:LOCALAPPDATA "Programs\JoCode"
  }
}
$resolvedInstallDir = Normalize-DirPath -Value $InstallDir

$managedNames = New-Object System.Collections.Generic.List[string]
if (Has-JsonProp $manifest 'managedFiles') {
  foreach ($entry in $manifest.managedFiles) {
    $name = [System.IO.Path]::GetFileName([string]$entry)
    if ($KnownManagedFiles -contains $name -and -not $managedNames.Contains($name)) {
      $managedNames.Add($name)
    }
  }
}
foreach ($fallbackName in $KnownManagedFiles) {
  if (-not $managedNames.Contains($fallbackName)) {
    $managedNames.Add($fallbackName)
  }
}

$filesToRemove = New-Object System.Collections.Generic.List[string]
if (Test-Path -LiteralPath $resolvedInstallDir -PathType Container) {
  foreach ($name in $managedNames) {
    $candidate = Join-Path $resolvedInstallDir $name
    if (Test-Path -LiteralPath $candidate -PathType Leaf) {
      $filesToRemove.Add($candidate)
    }
  }
}

$manifestMatchesDir = $false
if ((Has-JsonProp $manifest 'installDir') -and -not [string]::IsNullOrWhiteSpace([string]$manifest.installDir)) {
  $manifestMatchesDir = [string]::Equals((Normalize-DirPath -Value ([string]$manifest.installDir)), $resolvedInstallDir, [System.StringComparison]::OrdinalIgnoreCase)
}
$shouldRemovePath = [bool]((Has-JsonProp $manifest 'addedToPath') -and $manifestMatchesDir -and ($manifest.addedToPath -eq $true))

$userPathEntries = Read-UserPathEntries -OverrideFile $UserPathFile
$pathEntryPresent = $false
foreach ($entry in $userPathEntries) {
  if ([string]::Equals((Normalize-DirPath -Value $entry), $resolvedInstallDir, [System.StringComparison]::OrdinalIgnoreCase)) {
    $pathEntryPresent = $true
    break
  }
}
$willModifyPath = ($shouldRemovePath -and $pathEntryPresent)

Write-Host "JoCode Windows Uninstall Summary"
Write-Host ("  InstallDir:   {0}" -f $resolvedInstallDir)
Write-Host ("  Metadata:     {0}" -f $manifestPath)
Write-Host ("  Files found:  {0}" -f $filesToRemove.Count)
foreach ($f in $filesToRemove) {
  Write-Host ("    Remove file: {0}" -f $f)
}
if ($willModifyPath) {
  Write-Host ("  User PATH:    Remove {0}" -f $resolvedInstallDir)
} elseif ($pathEntryPresent) {
  Write-Host ("  User PATH:    Keep {0} (not added by JoCode installer)" -f $resolvedInstallDir)
} else {
  Write-Host "  User PATH:    No entry to remove"
}
Write-Host "  Preserved:    User config, credentials, SQLite databases, sessions, and repositories are untouched."

if ($DryRun) {
  Write-Host "[DRY RUN] No files or User PATH entries were modified."
  exit 0
}

$errors = New-Object System.Collections.Generic.List[string]
foreach ($f in $filesToRemove) {
  try {
    Remove-Item -LiteralPath $f -Force
  } catch {
    $errors.Add(("Failed to remove {0}: {1}" -f $f, $_.Exception.Message))
  }
}

if (Test-Path -LiteralPath $resolvedInstallDir -PathType Container) {
  if (@(Get-ChildItem -LiteralPath $resolvedInstallDir -Force).Count -eq 0) {
    Remove-Item -LiteralPath $resolvedInstallDir -Force -ErrorAction SilentlyContinue
  }
}

if ($willModifyPath -and $errors.Count -eq 0) {
  $remaining = @($userPathEntries | Where-Object {
    -not [string]::Equals((Normalize-DirPath -Value $_), $resolvedInstallDir, [System.StringComparison]::OrdinalIgnoreCase)
  })
  Write-UserPathEntries -Entries $remaining -OverrideFile $UserPathFile
}

if ($errors.Count -eq 0 -and (Test-Path -LiteralPath $manifestPath -PathType Leaf)) {
  if (-not (Has-JsonProp $manifest 'installDir') -or $manifestMatchesDir) {
    Remove-Item -LiteralPath $manifestPath -Force -ErrorAction SilentlyContinue
    if (Test-Path -LiteralPath $resolvedMetadataDir -PathType Container) {
      if (@(Get-ChildItem -LiteralPath $resolvedMetadataDir -Force).Count -eq 0) {
        Remove-Item -LiteralPath $resolvedMetadataDir -Force -ErrorAction SilentlyContinue
      }
    }
  }
}

if ($errors.Count -gt 0) {
  foreach ($err in $errors) {
    Write-Error $err
  }
  exit 1
}

Write-Host "JoCode uninstall completed."
