[CmdletBinding()]
param(
  [string]$SourceDir = "",
  [string]$InstallDir = "",
  [string]$ExpectedSha256 = "",
  [string]$ChecksumFile = "",
  [switch]$AddToPath,
  [string]$MetadataDir = "",
  [string]$UserPathFile = ""
)

$ErrorActionPreference = "Stop"
Set-StrictMode -Version Latest

$RequiredFiles = @("jocode.exe", "LICENSE", "THIRD_PARTY_NOTICES.txt", "README.txt")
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

function Test-WindowsX64Pe {
  param([string]$ExePath)
  $stream = [System.IO.File]::Open($ExePath, [System.IO.FileMode]::Open, [System.IO.FileAccess]::Read, [System.IO.FileShare]::ReadWrite)
  try {
    if ($stream.Length -lt 0x46) { return $false }
    $reader = New-Object System.IO.BinaryReader($stream)
    if ($reader.ReadUInt16() -ne 0x5A4D) { return $false }
    $stream.Seek(0x3C, [System.IO.SeekOrigin]::Begin) | Out-Null
    $peOffset = $reader.ReadUInt32()
    if ($peOffset -lt 0x40 -or $peOffset -gt 0x1000 -or ($peOffset + 6) -gt $stream.Length) { return $false }
    $stream.Seek($peOffset, [System.IO.SeekOrigin]::Begin) | Out-Null
    if ($reader.ReadUInt32() -ne 0x00004550) { return $false }
    $machine = $reader.ReadUInt16()
    return ($machine -eq 0x8664)
  } finally {
    $stream.Dispose()
  }
}

function Resolve-ExpectedSha256 {
  param(
    [string]$ExplicitHash,
    [string]$ExplicitFile,
    [string]$SourceRoot
  )
  if (-not [string]::IsNullOrWhiteSpace($ExplicitHash)) {
    $cleaned = $ExplicitHash.Trim().ToLowerInvariant()
    if ($cleaned -notmatch '^[0-9a-f]{64}$') {
      throw "Invalid -ExpectedSha256 format. Expected 64 hexadecimal characters."
    }
    return $cleaned
  }

  $candidates = @()
  if (-not [string]::IsNullOrWhiteSpace($ExplicitFile)) {
    if (-not (Test-Path -LiteralPath $ExplicitFile -PathType Leaf)) {
      throw "Checksum file not found: $ExplicitFile"
    }
    $candidates = @($ExplicitFile)
  } else {
    $candidates = @(
      (Join-Path $SourceRoot "SHA256SUMS"),
      (Join-Path $SourceRoot "jocode.exe.sha256"),
      (Join-Path (Split-Path -Parent $SourceRoot) "release\SHA256SUMS")
    ) | Where-Object { -not [string]::IsNullOrWhiteSpace($_) -and (Test-Path -LiteralPath $_ -PathType Leaf) }
  }

  foreach ($candidate in $candidates) {
    $lines = (Read-Utf8Text -Path $candidate) -split "\r?\n"
    foreach ($line in $lines) {
      $trimmed = $line.Trim()
      if ([string]::IsNullOrWhiteSpace($trimmed) -or $trimmed.StartsWith("#")) { continue }
      if ($trimmed -match '^([0-9a-fA-F]{64})(?:\s+\*?(.+))?$') {
        $digest = $Matches[1].ToLowerInvariant()
        $entryName = if ($Matches[2]) { [System.IO.Path]::GetFileName($Matches[2].Trim()) } else { "" }
        if ($entryName -eq "" -and $candidate.EndsWith("jocode.exe.sha256", [System.StringComparison]::OrdinalIgnoreCase)) {
          return $digest
        }
        if ([string]::Equals($entryName, "jocode.exe", [System.StringComparison]::OrdinalIgnoreCase)) {
          return $digest
        }
      }
    }
  }

  throw "No SHA-256 checksum supplied or discovered for jocode.exe. Pass -ChecksumFile <SHA256SUMS> or -ExpectedSha256 <64-hex>."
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
    $parent = Split-Path -Parent $OverrideFile
    if (-not [string]::IsNullOrWhiteSpace($parent) -and -not (Test-Path -LiteralPath $parent)) {
      New-Item -ItemType Directory -Path $parent -Force | Out-Null
    }
    Write-Utf8Text -Path $OverrideFile -Content $joined
    return
  }
  [Environment]::SetEnvironmentVariable("Path", $joined, "User")
}

function Read-InstalledVersion {
  param([string]$ReadmePath)
  $content = Read-Utf8Text -Path $ReadmePath
  if ($content -match '(?m)^Version:\s*([^\r\n]+)\s*$') {
    return $Matches[1].Trim()
  }
  return "unknown"
}

if ([string]::IsNullOrWhiteSpace($SourceDir)) {
  $scriptExe = Join-Path $PSScriptRoot "jocode.exe"
  if (Test-Path -LiteralPath $scriptExe -PathType Leaf) {
    $SourceDir = $PSScriptRoot
  } else {
    $repoDist = Join-Path (Split-Path -Parent $PSScriptRoot) "dist\windows-x64"
    $SourceDir = $repoDist
  }
}

if (-not (Test-Path -LiteralPath $SourceDir -PathType Container)) {
  throw "Distribution directory not found: $SourceDir"
}
$resolvedSourceDir = Normalize-DirPath -Value $SourceDir

if ([string]::IsNullOrWhiteSpace($InstallDir)) {
  if ([string]::IsNullOrWhiteSpace($env:LOCALAPPDATA)) {
    throw "LOCALAPPDATA is not set; pass -InstallDir explicitly."
  }
  $InstallDir = Join-Path $env:LOCALAPPDATA "Programs\JoCode"
}
$resolvedInstallDir = Normalize-DirPath -Value $InstallDir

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

if ([string]::IsNullOrWhiteSpace($UserPathFile) -and -not [string]::IsNullOrWhiteSpace($env:JOCODE_USER_PATH_FILE)) {
  $UserPathFile = $env:JOCODE_USER_PATH_FILE
}

foreach ($file in $RequiredFiles) {
  $full = Join-Path $resolvedSourceDir $file
  if (-not (Test-Path -LiteralPath $full -PathType Leaf)) {
    throw "Missing required distribution file '$file' in $resolvedSourceDir"
  }
  $info = Get-Item -LiteralPath $full
  if ($info.Length -le 0) {
    throw "Required distribution file is empty: $full"
  }
}

$sourceExe = Join-Path $resolvedSourceDir "jocode.exe"
if (-not (Test-WindowsX64Pe -ExePath $sourceExe)) {
  throw "Invalid executable format or unsupported architecture (expected Windows x64 PE binary): $sourceExe"
}

$expectedHash = Resolve-ExpectedSha256 -ExplicitHash $ExpectedSha256 -ExplicitFile $ChecksumFile -SourceRoot $resolvedSourceDir
$actualHash = (Get-FileHash -LiteralPath $sourceExe -Algorithm SHA256).Hash.ToLowerInvariant()
if (-not [string]::Equals($actualHash, $expectedHash, [System.StringComparison]::OrdinalIgnoreCase)) {
  throw "SHA-256 checksum verification failed for $sourceExe (expected $expectedHash, got $actualHash)."
}

$tempBase = if (-not [string]::IsNullOrWhiteSpace($env:TEMP)) { $env:TEMP } else { [System.IO.Path]::GetTempPath() }
$stagingRoot = Join-Path $tempBase ("jocode-install-" + [guid]::NewGuid().ToString("N").Substring(0, 8))
$stagedFilesDir = Join-Path $stagingRoot "files"
$backupDir = Join-Path $stagingRoot "backup"

$installDirExisted = Test-Path -LiteralPath $resolvedInstallDir
$backedUpFiles = New-Object System.Collections.Generic.List[string]
$createdFiles = New-Object System.Collections.Generic.List[string]

try {
  New-Item -ItemType Directory -Path $stagedFilesDir -Force | Out-Null
  New-Item -ItemType Directory -Path $backupDir -Force | Out-Null

  foreach ($file in $RequiredFiles) {
    [System.IO.File]::Copy((Join-Path $resolvedSourceDir $file), (Join-Path $stagedFilesDir $file), $true)
  }

  $stagedExe = Join-Path $stagedFilesDir "jocode.exe"
  $stagedHash = (Get-FileHash -LiteralPath $stagedExe -Algorithm SHA256).Hash.ToLowerInvariant()
  if (-not [string]::Equals($stagedHash, $expectedHash, [System.StringComparison]::OrdinalIgnoreCase)) {
    throw "Staged SHA-256 checksum mismatch after staging copy."
  }

  $version = Read-InstalledVersion -ReadmePath (Join-Path $stagedFilesDir "README.txt")

  if (-not $installDirExisted) {
    New-Item -ItemType Directory -Path $resolvedInstallDir -Force | Out-Null
  }

  foreach ($file in $RequiredFiles) {
    $destPath = Join-Path $resolvedInstallDir $file
    if (Test-Path -LiteralPath $destPath -PathType Leaf) {
      [System.IO.File]::Copy($destPath, (Join-Path $backupDir $file), $true)
      $backedUpFiles.Add($file)
    }
  }

  try {
    foreach ($file in $RequiredFiles) {
      $stagedSource = Join-Path $stagedFilesDir $file
      $destPath = Join-Path $resolvedInstallDir $file
      $wasBackedUp = $backedUpFiles.Contains($file)
      [System.IO.File]::Copy($stagedSource, $destPath, $true)
      if (-not $wasBackedUp) {
        $createdFiles.Add($file)
      }
    }
  } catch {
    foreach ($file in $createdFiles) {
      $destPath = Join-Path $resolvedInstallDir $file
      if (Test-Path -LiteralPath $destPath -PathType Leaf) {
        Remove-Item -LiteralPath $destPath -Force -ErrorAction SilentlyContinue
      }
    }
    foreach ($file in $backedUpFiles) {
      $backupPath = Join-Path $backupDir $file
      $destPath = Join-Path $resolvedInstallDir $file
      if (Test-Path -LiteralPath $backupPath -PathType Leaf) {
        [System.IO.File]::Copy($backupPath, $destPath, $true)
      }
    }
    if (-not $installDirExisted -and (Test-Path -LiteralPath $resolvedInstallDir -PathType Container)) {
      if (@(Get-ChildItem -LiteralPath $resolvedInstallDir -Force).Count -eq 0) {
        Remove-Item -LiteralPath $resolvedInstallDir -Force -ErrorAction SilentlyContinue
      }
    }
    throw "Installation failed while writing to $resolvedInstallDir (previous files restored): $($_.Exception.Message)"
  }

  $manifestPath = Join-Path $resolvedMetadataDir "install.json"
  $priorAddedToPath = $false
  if (Test-Path -LiteralPath $manifestPath -PathType Leaf) {
    try {
      $prior = (Read-Utf8Text -Path $manifestPath) | ConvertFrom-Json
      if ($prior -and $prior.PSObject.Properties['installDir'] -and $prior.PSObject.Properties['addedToPath'] -and ($prior.addedToPath -eq $true)) {
        if ([string]::Equals((Normalize-DirPath -Value ([string]$prior.installDir)), $resolvedInstallDir, [System.StringComparison]::OrdinalIgnoreCase)) {
          $priorAddedToPath = $true
        }
      }
    } catch {
      $priorAddedToPath = $false
    }
  }

  $existingEntries = Read-UserPathEntries -OverrideFile $UserPathFile
  $alreadyOnPath = $false
  foreach ($entry in $existingEntries) {
    if ([string]::Equals((Normalize-DirPath -Value $entry), $resolvedInstallDir, [System.StringComparison]::OrdinalIgnoreCase)) {
      $alreadyOnPath = $true
      break
    }
  }

  $addedToPath = $priorAddedToPath
  $pathUpdatedNow = $false
  if ($AddToPath) {
    if (-not $alreadyOnPath) {
      $updatedEntries = @($existingEntries) + @($resolvedInstallDir)
      Write-UserPathEntries -Entries $updatedEntries -OverrideFile $UserPathFile
      $addedToPath = $true
      $pathUpdatedNow = $true
    }
  }

  New-Item -ItemType Directory -Path $resolvedMetadataDir -Force | Out-Null
  $manifest = [ordered]@{
    product = "JoCode"
    version = $version
    architecture = "x64"
    installDir = $resolvedInstallDir
    installMethod = "powershell-user"
    managedFiles = $RequiredFiles
    addedToPath = [bool]$addedToPath
    exeSha256 = $actualHash
    installedAt = [DateTime]::UtcNow.ToString("o")
  }
  Write-Utf8Text -Path $manifestPath -Content ($manifest | ConvertTo-Json -Depth 4)

  Write-Host "JoCode installation succeeded."
  Write-Host ("  Product:      JoCode v{0} (windows-x64)" -f $version)
  Write-Host ("  InstallDir:   {0}" -f $resolvedInstallDir)
  Write-Host ("  Executable:   {0}" -f (Join-Path $resolvedInstallDir "jocode.exe"))
  Write-Host ("  SHA-256:      {0}" -f $actualHash)
  Write-Host ("  Metadata:     {0}" -f $manifestPath)
  if ($pathUpdatedNow) {
    Write-Host ("  User PATH:    Added {0} (open a new terminal to run 'jocode' directly)" -f $resolvedInstallDir)
  } elseif ($AddToPath -and $alreadyOnPath) {
    Write-Host ("  User PATH:    Already contains {0}" -f $resolvedInstallDir)
  } else {
    Write-Host ("  User PATH:    Unchanged (pass -AddToPath to register {0})" -f $resolvedInstallDir)
  }
  Write-Host "  User data:    Existing config, credentials, and SQLite sessions preserved."
} finally {
  if (Test-Path -LiteralPath $stagingRoot) {
    Remove-Item -LiteralPath $stagingRoot -Recurse -Force -ErrorAction SilentlyContinue
  }
}
