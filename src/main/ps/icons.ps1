# PurpleOS - extract real application icons as PNG (read-only for apps).
# Uses IShellItemImageFactory (Windows Vista+), which works for .exe, .lnk, .url
# and Store apps via "shell:AppsFolder\<AppUserModelID>".
# Input: JSON file [{ "key": "...", "source": "...", "out": "C:\...\x.png" }]
param([Parameter(Mandatory = $true)][string]$Jobs, [int]$Size = 128)

$ErrorActionPreference = 'Stop'
Add-Type -ReferencedAssemblies System.Drawing -TypeDefinition @'
using System;
using System.Drawing;
using System.Drawing.Imaging;
using System.Drawing.Drawing2D;
using System.Runtime.InteropServices;

public static class PurpleIcons {
  [StructLayout(LayoutKind.Sequential)] public struct SIZE { public int cx; public int cy; }

  [ComImport, Guid("bcc18b79-ba16-442f-80c4-8a59c30c463b"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
  interface IShellItemImageFactory { [PreserveSig] int GetImage(SIZE size, int flags, out IntPtr phbm); }

  [DllImport("shell32.dll", CharSet = CharSet.Unicode, PreserveSig = false)]
  static extern void SHCreateItemFromParsingName(string path, IntPtr pbc, [In] ref Guid riid,
      [MarshalAs(UnmanagedType.Interface)] out IShellItemImageFactory ppv);

  [DllImport("gdi32.dll")] static extern bool DeleteObject(IntPtr h);

  public static string Save(string source, string outPath, int size) {
    string err;
    Bitmap bmp = source.EndsWith(".png", StringComparison.OrdinalIgnoreCase) ? LoadPicture(source) : FromShell(source, size, out err);
    if (bmp == null) return "no image";
    using (bmp) Fit(bmp, outPath, size);
    return "ok";
  }

  // A ready-made picture (e.g. a Store app logo) as 32-bit ARGB.
  static Bitmap LoadPicture(string path) {
    using (Bitmap src = new Bitmap(path)) {
      Bitmap b = new Bitmap(src.Width, src.Height, PixelFormat.Format32bppArgb);
      using (Graphics g = Graphics.FromImage(b)) g.DrawImage(src, 0, 0, src.Width, src.Height);
      return b;
    }
  }

  // The shell's icon for an exe / shortcut / Store app, with its alpha channel kept.
  static Bitmap FromShell(string source, int size, out string err) {
    err = null;
    Guid iid = new Guid("bcc18b79-ba16-442f-80c4-8a59c30c463b");
    IShellItemImageFactory f;
    SHCreateItemFromParsingName(source, IntPtr.Zero, ref iid, out f);
    SIZE sz; sz.cx = size; sz.cy = size;
    IntPtr hbm;
    int hr = f.GetImage(sz, 0x4 | 0x1, out hbm); // SIIGBF_ICONONLY | SIIGBF_BIGGERSIZEOK
    Marshal.ReleaseComObject(f);
    if (hr != 0 || hbm == IntPtr.Zero) { err = "GetImage failed 0x" + hr.ToString("X"); return null; }
    try {
      using (Bitmap raw = Image.FromHbitmap(hbm)) {
        // FromHbitmap drops alpha; copy the raw 32bpp rows (stride may be negative for bottom-up DIBs)
        int w = raw.Width, h = raw.Height, row = w * 4;
        Rectangle r = new Rectangle(0, 0, w, h);
        byte[] px = new byte[row * h];
        BitmapData d = raw.LockBits(r, ImageLockMode.ReadOnly, PixelFormat.Format32bppRgb);
        try { for (int y = 0; y < h; y++) Marshal.Copy(new IntPtr(d.Scan0.ToInt64() + (long)y * d.Stride), px, y * row, row); }
        finally { raw.UnlockBits(d); }
        bool hasAlpha = false;
        for (int i = 3; i < px.Length; i += 4) { if (px[i] != 0) { hasAlpha = true; break; } }
        if (!hasAlpha) for (int i = 3; i < px.Length; i += 4) px[i] = 255;
        Bitmap pm = new Bitmap(w, h, hasAlpha ? PixelFormat.Format32bppPArgb : PixelFormat.Format32bppArgb);
        BitmapData o = pm.LockBits(r, ImageLockMode.WriteOnly, pm.PixelFormat);
        try { for (int y = 0; y < h; y++) Marshal.Copy(px, y * row, new IntPtr(o.Scan0.ToInt64() + (long)y * o.Stride), row); }
        finally { pm.UnlockBits(o); }
        Bitmap b = new Bitmap(w, h, PixelFormat.Format32bppArgb);
        using (Graphics g = Graphics.FromImage(b)) g.DrawImage(pm, 0, 0, w, h);
        pm.Dispose();
        return b;
      }
    } finally { DeleteObject(hbm); }
  }

  // Small icons (a 32 px icon centred on a big canvas, often inside a faint grey frame, or a tiny
  // glyph on a Store tile) look broken: crop to the solid pixels, ignoring the canvas edge, and
  // scale up to fill the icon. Always writes a size x size PNG.
  static void Fit(Bitmap b, string outPath, int size) {
    int w = b.Width, h = b.Height, row = w * 4;
    byte[] px = new byte[row * h];
    Rectangle r = new Rectangle(0, 0, w, h);
    BitmapData d = b.LockBits(r, ImageLockMode.ReadOnly, PixelFormat.Format32bppArgb);
    try { for (int y = 0; y < h; y++) Marshal.Copy(new IntPtr(d.Scan0.ToInt64() + (long)y * d.Stride), px, y * row, row); }
    finally { b.UnlockBits(d); }
    int m = Math.Max(2, w / 32);
    int minX = w, minY = h, maxX = -1, maxY = -1;
    for (int y = m; y < h - m; y++) for (int x = m; x < w - m; x++) {
      if (px[y * row + x * 4 + 3] > 150) { if (x < minX) minX = x; if (x > maxX) maxX = x; if (y < minY) minY = y; if (y > maxY) maxY = y; }
    }
    using (Bitmap outBmp = new Bitmap(size, size, PixelFormat.Format32bppArgb))
    using (Graphics g = Graphics.FromImage(outBmp)) {
      g.InterpolationMode = InterpolationMode.HighQualityBicubic;
      g.PixelOffsetMode = PixelOffsetMode.HighQuality;
      g.SmoothingMode = SmoothingMode.HighQuality;
      int bw = maxX - minX + 1, bh = maxY - minY + 1;
      if (maxX >= 0 && Math.Max(bw, bh) < Math.Max(w, h) * 0.8) {
        // grow the crop a little so soft edges / shadows are kept
        int grow = Math.Max(1, Math.Max(bw, bh) / 16);
        minX = Math.Max(0, minX - grow); minY = Math.Max(0, minY - grow);
        bw = Math.Min(w - minX, bw + 2 * grow); bh = Math.Min(h - minY, bh + 2 * grow);
        int side = Math.Max(bw, bh);
        float pad = size * 0.04f;
        float scale = (size - 2 * pad) / side;
        float dw = bw * scale, dh = bh * scale;
        g.DrawImage(b, new RectangleF((size - dw) / 2f, (size - dh) / 2f, dw, dh), new RectangleF(minX, minY, bw, bh), GraphicsUnit.Pixel);
      } else {
        float scale = (float)size / Math.Max(w, h);
        g.DrawImage(b, new RectangleF((size - w * scale) / 2f, (size - h * scale) / 2f, w * scale, h * scale));
      }
      outBmp.Save(outPath, ImageFormat.Png);
    }
  }
}
'@

$items = [IO.File]::ReadAllText($Jobs, [Text.Encoding]::UTF8) | ConvertFrom-Json
$results = @(foreach ($it in $items) {
    $status = 'ok'
    try { $status = [PurpleIcons]::Save($it.source, $it.out, $Size) } catch { $status = $_.Exception.Message }
    [pscustomobject]@{ key = $it.key; status = $status }
  })
[IO.File]::WriteAllText("$Jobs.result.json", ($results | ConvertTo-Json -Compress), (New-Object Text.UTF8Encoding $false))
