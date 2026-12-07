# PurpleOS media helper: reads the Windows media sessions (the same ones the Windows 10
# volume flyout shows) for Spotify / Yandex Music and forwards play/pause/next/previous.
# Documented WinRT API (Windows.Media.Control, Windows 10 1809+). No hooks, no injection.
# stdout: one JSON line whenever something changes. stdin: "toggle|next|prev|play|pause <sourceAppId>".
param([string]$ArtDir, [string]$Match = 'spotify|yandex')
$ErrorActionPreference = 'Stop'
[Console]::OutputEncoding = [Text.Encoding]::UTF8
Add-Type -AssemblyName System.Runtime.WindowsRuntime
$null = [Windows.Media.Control.GlobalSystemMediaTransportControlsSessionManager, Windows.Media.Control, ContentType = WindowsRuntime]
$null = [Windows.Storage.Streams.IRandomAccessStreamWithContentType, Windows.Storage.Streams, ContentType = WindowsRuntime]
$null = [Windows.Storage.Streams.IInputStream, Windows.Storage.Streams, ContentType = WindowsRuntime]
# The thumbnail stream arrives as a raw COM object; invoking the converter via reflection lets .NET cast it.
$asStreamForRead = [System.IO.WindowsRuntimeStreamExtensions].GetMethod('AsStreamForRead', [Type[]]@([Windows.Storage.Streams.IInputStream]))

$asTaskOp = ([System.WindowsRuntimeSystemExtensions].GetMethods() | Where-Object {
  $_.Name -eq 'AsTask' -and $_.GetParameters().Count -eq 1 -and $_.GetParameters()[0].ParameterType.Name -eq 'IAsyncOperation`1' })[0]
function Await($op, [Type]$type) {
  $t = $asTaskOp.MakeGenericMethod($type).Invoke($null, @($op))
  if (-not $t.Wait(4000)) { return $null }
  return $t.Result
}

$mgr = Await ([Windows.Media.Control.GlobalSystemMediaTransportControlsSessionManager]::RequestAsync()) ([Windows.Media.Control.GlobalSystemMediaTransportControlsSessionManager])
$propsType = [Windows.Media.Control.GlobalSystemMediaTransportControlsSessionMediaProperties]
$streamType = [Windows.Storage.Streams.IRandomAccessStreamWithContentType]
$artCache = @{}
$last = ''
# Console.In.ReadLineAsync is synchronous in .NET Framework; a StreamReader over the raw
# stdin stream reads on a thread-pool thread, so the loop keeps running.
$stdin = New-Object IO.StreamReader([Console]::OpenStandardInput(), [Text.Encoding]::UTF8)
$pending = $stdin.ReadLineAsync()

function SaveArt($props, [string]$key) {
  if (-not $props.Thumbnail -or -not $ArtDir) { return $null }
  if ($artCache.ContainsKey($key)) { return $artCache[$key] }
  try {
    $s = Await ($props.Thumbnail.OpenReadAsync()) $streamType
    if (-not $s) { return $null }
    $net = $asStreamForRead.Invoke($null, @($s))
    $name = 'art-' + ([BitConverter]::ToString([Security.Cryptography.MD5]::Create().ComputeHash([Text.Encoding]::UTF8.GetBytes($key))).Replace('-', '').Substring(0, 16)) + '.img'
    $file = Join-Path $ArtDir $name
    $fs = [IO.File]::Create($file); $net.CopyTo($fs); $fs.Close(); $net.Dispose()
    $artCache[$key] = $file
    return $file
  } catch { return $null }
}

function Session([string]$app) {
  foreach ($s in $mgr.GetSessions()) { if ($s.SourceAppUserModelId -eq $app) { return $s } }
  return $null
}

while ($true) {
  # commands from PurpleOS
  if ($pending.IsCompleted) {
    $line = $pending.Result
    if ($null -eq $line) { break } # PurpleOS closed the pipe
    $cmd, $app = $line.Split(' ', 2)
    $s = Session $app
    if ($s) {
      try {
        switch ($cmd) {
          'toggle' { $null = Await ($s.TryTogglePlayPauseAsync()) ([bool]) }
          'next' { $null = Await ($s.TrySkipNextAsync()) ([bool]) }
          'prev' { $null = Await ($s.TrySkipPreviousAsync()) ([bool]) }
          'play' { $null = Await ($s.TryPlayAsync()) ([bool]) }
          'pause' { $null = Await ($s.TryPauseAsync()) ([bool]) }
        }
      } catch { }
    }
    $pending = $stdin.ReadLineAsync()
    Start-Sleep -Milliseconds 120
  }

  $out = @()
  try {
    foreach ($s in $mgr.GetSessions()) {
      $id = $s.SourceAppUserModelId
      if ($id -notmatch $Match) { continue }
      $p = Await ($s.TryGetMediaPropertiesAsync()) $propsType
      $pb = $s.GetPlaybackInfo()
      $tl = $s.GetTimelineProperties()
      $title = if ($p) { $p.Title } else { '' }
      $artist = if ($p) { $p.Artist } else { '' }
      $art = if ($p -and $title) { SaveArt $p "$id|$title|$artist" } else { $null }
      $out += [pscustomobject]@{
        app = $id; title = $title; artist = $artist; album = $(if ($p) { $p.AlbumTitle } else { '' })
        status = "$($pb.PlaybackStatus)"; art = $art
        canNext = $pb.Controls.IsNextEnabled; canPrev = $pb.Controls.IsPreviousEnabled
        position = [int]$tl.Position.TotalSeconds; duration = [int]$tl.EndTime.TotalSeconds
      }
    }
  } catch { }
  $json = ConvertTo-Json -InputObject @($out) -Compress -Depth 3
  if ($json -ne $last) { $last = $json; [Console]::Out.WriteLine($json); [Console]::Out.Flush() }
  Start-Sleep -Milliseconds 700
}
