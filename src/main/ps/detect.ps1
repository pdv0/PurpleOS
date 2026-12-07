# PurpleOS - application detection (read-only).
# Windows 10 compatible: PowerShell 5.1, Get-StartApps (StartLayout module),
# Get-AppxPackage, WScript.Shell COM, registry reads. Writes nothing except the
# JSON result file passed as -Out. Never modifies the registry or applications.
param([Parameter(Mandatory = $true)][string]$Out, [string]$ExtraFolders = '')

$ErrorActionPreference = 'SilentlyContinue'
$result = [ordered]@{}

# 1. Windows application registration: everything the Start menu can launch
#    (Win32 + UWP/Store apps) with its AppUserModelID / parsing name.
$result.startApps = @(Get-StartApps | ForEach-Object {
    [pscustomobject]@{ name = $_.Name; appId = $_.AppID }
  })

# 2. Start Menu + Desktop shortcuts (.lnk and .url)
$shell = New-Object -ComObject WScript.Shell
$shortcutRoots = @(
  @{ dir = "$env:ProgramData\Microsoft\Windows\Start Menu\Programs"; src = 'startmenu' },
  @{ dir = "$env:APPDATA\Microsoft\Windows\Start Menu\Programs"; src = 'startmenu' },
  @{ dir = [Environment]::GetFolderPath('Desktop'); src = 'desktop' },
  @{ dir = [Environment]::GetFolderPath('CommonDesktopDirectory'); src = 'desktop' }
)
foreach ($f in ($ExtraFolders -split '\|')) {
  if ($f -and (Test-Path -LiteralPath $f)) { $shortcutRoots += @{ dir = $f; src = 'userfolder' } }
}

function Read-UrlFile($path) {
  $url = $null; $icon = $null
  foreach ($line in [IO.File]::ReadAllLines($path)) {
    if ($line -match '^URL=(.+)$') { $url = $Matches[1].Trim() }
    elseif ($line -match '^IconFile=(.+)$') { $icon = $Matches[1].Trim() }
  }
  return @($url, $icon)
}

$result.shortcuts = @(foreach ($root in $shortcutRoots) {
    if (-not (Test-Path -LiteralPath $root.dir)) { continue }
    # Desktop: top level only (never walk personal subfolders).
    # Start Menu: recursive. User-selected folders: 2 levels, .exe allowed.
    $files = switch ($root.src) {
      'startmenu' { Get-ChildItem -LiteralPath $root.dir -Recurse -File -Include *.lnk, *.url }
      'desktop' { Get-ChildItem -LiteralPath $root.dir -File | Where-Object { $_.Extension -in '.lnk', '.url' } }
      default { Get-ChildItem -LiteralPath $root.dir -Recurse -Depth 2 -File | Where-Object { $_.Extension -in '.lnk', '.url', '.exe' } }
    }
    $files | ForEach-Object {
      $item = $_
      $rel = $item.DirectoryName.Substring([Math]::Min($root.dir.Length, $item.DirectoryName.Length)).TrimStart('\')
      if ($item.Extension -eq '.lnk') {
        $s = $shell.CreateShortcut($item.FullName)
        [pscustomobject]@{ path = $item.FullName; name = $item.BaseName; folder = $rel; source = $root.src; kind = 'lnk'
          target = $s.TargetPath; args = $s.Arguments; workDir = $s.WorkingDirectory; icon = $s.IconLocation }
      } elseif ($item.Extension -eq '.url') {
        $u = Read-UrlFile $item.FullName
        [pscustomobject]@{ path = $item.FullName; name = $item.BaseName; folder = $rel; source = $root.src; kind = 'url'
          target = $u[0]; args = ''; workDir = ''; icon = $u[1] }
      } else {
        [pscustomobject]@{ path = $item.FullName; name = $item.BaseName; folder = $rel; source = $root.src; kind = 'exe'
          target = $item.FullName; args = ''; workDir = $item.DirectoryName; icon = '' }
      }
    }
  })

# 3. Installed packages (UWP / Store / MSIX) - works without the Store app.
$result.packages = @(Get-AppxPackage | Where-Object { -not $_.IsFramework -and $_.InstallLocation } | ForEach-Object {
    [pscustomobject]@{ name = $_.Name; family = $_.PackageFamilyName; installLocation = $_.InstallLocation }
  })

# 4. Installed application information (Uninstall keys) - used for enrichment.
$uninstallKeys = @(
  'HKLM:\SOFTWARE\Microsoft\Windows\CurrentVersion\Uninstall\*',
  'HKLM:\SOFTWARE\WOW6432Node\Microsoft\Windows\CurrentVersion\Uninstall\*',
  'HKCU:\SOFTWARE\Microsoft\Windows\CurrentVersion\Uninstall\*'
)
$result.installed = @(Get-ItemProperty -Path $uninstallKeys | Where-Object { $_.DisplayName -and -not $_.SystemComponent } | ForEach-Object {
    [pscustomobject]@{ name = $_.DisplayName; publisher = $_.Publisher; installLocation = $_.InstallLocation; displayIcon = $_.DisplayIcon; uninstall = $_.UninstallString }
  })

# 5. App Paths registration (exe name -> full path)
$result.appPaths = @(foreach ($k in 'HKLM:\SOFTWARE\Microsoft\Windows\CurrentVersion\App Paths', 'HKCU:\SOFTWARE\Microsoft\Windows\CurrentVersion\App Paths') {
    Get-ChildItem -Path $k | ForEach-Object {
      $v = (Get-ItemProperty -LiteralPath $_.PSPath).'(default)'
      if ($v) { [pscustomobject]@{ exe = $_.PSChildName; path = $v.Trim('"') } }
    }
  })

# 6. App execution aliases
$result.aliases = @(Get-ChildItem -LiteralPath "$env:LOCALAPPDATA\Microsoft\WindowsApps" -Filter *.exe -File -Force | ForEach-Object { $_.Name })

# 7. Registered URL protocols that launchers use
$protocols = 'steam', 'com.epicgames.launcher', 'discord', 'spotify', 'tg', 'minecraft', 'xbox', 'roblox-player', 'roblox-studio', 'uplay', 'origin2', 'battlenet', 'msxbox'
$urlSchemes = $result.shortcuts | Where-Object { $_.kind -eq 'url' -and $_.target -match '^([a-zA-Z][\w.+-]*):' } | ForEach-Object { $Matches[1].ToLower() }
$result.protocols = [ordered]@{}
foreach ($p in ($protocols + $urlSchemes | Select-Object -Unique)) {
  $isProto = $false
  $k = [Microsoft.Win32.Registry]::ClassesRoot.OpenSubKey($p)
  if ($k) {
    $isProto = ($null -ne $k.GetValue('URL Protocol')) -or ($p -in 'http', 'https')
    $k.Close()
  }
  $result.protocols[$p] = $isProto
}

# 8. Launcher registration (install paths only - no account data)
$steam = Get-ItemProperty -LiteralPath 'HKCU:\Software\Valve\Steam'
$result.steam = [pscustomobject]@{ exe = $steam.SteamExe; path = $steam.SteamPath }
$obs = Get-ItemProperty -LiteralPath 'HKLM:\SOFTWARE\OBS Studio'
$result.obs = $obs.'(default)'

$json = $result | ConvertTo-Json -Depth 5 -Compress
[IO.File]::WriteAllText($Out, $json, (New-Object Text.UTF8Encoding $false))
