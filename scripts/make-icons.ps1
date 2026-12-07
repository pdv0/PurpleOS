# Builds every PurpleOS icon from the logo image assets/logo-source.png:
# icon.png (256), tray.png (16), tray@2x.png (32), icon.ico (256/64/48/32/24/16, PNG-in-ICO).
param([string]$Source, [string]$OutDir)
$root = Split-Path $PSScriptRoot -Parent
if (-not $OutDir) { $OutDir = Join-Path $root 'assets' }
if (-not $Source) { $Source = Join-Path $OutDir 'logo-source.png' }
Add-Type -AssemblyName System.Drawing
$src = [Drawing.Image]::FromFile($Source)

function Render([int]$size, [double]$pad) {
  $b = New-Object Drawing.Bitmap $size, $size, ([Drawing.Imaging.PixelFormat]::Format32bppArgb)
  $g = [Drawing.Graphics]::FromImage($b)
  $g.InterpolationMode = 'HighQualityBicubic'; $g.SmoothingMode = 'AntiAlias'; $g.PixelOffsetMode = 'HighQuality'; $g.CompositingQuality = 'HighQuality'
  $avail = $size * (1 - 2 * $pad)
  $scale = [Math]::Min($avail / $src.Width, $avail / $src.Height)
  $w = $src.Width * $scale; $h = $src.Height * $scale
  $g.DrawImage($src, [single](($size - $w) / 2), [single](($size - $h) / 2), [single]$w, [single]$h)
  $g.Dispose()
  return $b
}
function PngBytes($bmp) { $ms = New-Object IO.MemoryStream; $bmp.Save($ms, [Drawing.Imaging.ImageFormat]::Png); return ,$ms.ToArray() }

(Render 256 0.04).Save((Join-Path $OutDir 'icon.png'), [Drawing.Imaging.ImageFormat]::Png)
(Render 16 0.0).Save((Join-Path $OutDir 'tray.png'), [Drawing.Imaging.ImageFormat]::Png)
(Render 32 0.0).Save((Join-Path $OutDir 'tray@2x.png'), [Drawing.Imaging.ImageFormat]::Png)

$sizes = 256, 64, 48, 32, 24, 16
$imgs = foreach ($s in $sizes) { ,(PngBytes (Render $s ($(if ($s -ge 48) { 0.04 } else { 0 })))) }
$fs = [IO.File]::Create((Join-Path $OutDir 'icon.ico'))
$bw = New-Object IO.BinaryWriter $fs
$bw.Write([uint16]0); $bw.Write([uint16]1); $bw.Write([uint16]$sizes.Count)
$offset = 6 + 16 * $sizes.Count
for ($i = 0; $i -lt $sizes.Count; $i++) {
  $s = $sizes[$i]; $len = $imgs[$i].Length
  $bw.Write([byte]($s % 256)); $bw.Write([byte]($s % 256)); $bw.Write([byte]0); $bw.Write([byte]0)
  $bw.Write([uint16]1); $bw.Write([uint16]32); $bw.Write([uint32]$len); $bw.Write([uint32]$offset)
  $offset += $len
}
foreach ($d in $imgs) { $bw.Write($d) }
$bw.Close(); $src.Dispose()
Get-ChildItem $OutDir | Select-Object Name, Length
