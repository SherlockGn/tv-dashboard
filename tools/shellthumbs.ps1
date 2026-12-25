param([string]$List, [int]$W = 480, [int]$H = 270)
# 用 Windows 资源管理器（Shell）的缩略图接口 IShellItemImageFactory 生成视频缩略图。
# $List 是 UTF-8 JSON 文件：[{ "in": 视频绝对路径, "out": 输出 jpg 路径 }, ...]
Add-Type -AssemblyName System.Drawing
Add-Type @"
using System;
using System.Drawing;
using System.Drawing.Imaging;
using System.Runtime.InteropServices;

public class ShellThumb {
    [ComImport, Guid("bcc18b79-ba16-442f-80c4-8a59c30c463b"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
    interface IShellItemImageFactory {
        void GetImage(SIZE size, int flags, out IntPtr phbm);
    }
    [StructLayout(LayoutKind.Sequential)]
    struct SIZE { public int cx; public int cy; }
    [DllImport("shell32.dll", CharSet = CharSet.Unicode, PreserveSig = false)]
    static extern void SHCreateItemFromParsingName(string path, IntPtr pbc, ref Guid riid,
        [MarshalAs(UnmanagedType.Interface)] out IShellItemImageFactory factory);
    [DllImport("gdi32.dll")] static extern bool DeleteObject(IntPtr h);

    public static void Save(string path, string outPath, int w, int h) {
        Guid g = new Guid("bcc18b79-ba16-442f-80c4-8a59c30c463b");
        IShellItemImageFactory f;
        SHCreateItemFromParsingName(path, IntPtr.Zero, ref g, out f);
        IntPtr hbmp = IntPtr.Zero;
        try {
            try {
                f.GetImage(new SIZE { cx = w, cy = h }, 0x8, out hbmp); // THUMBNAILONLY：只要真缩略图，不要图标
            } catch (COMException) {
                f.GetImage(new SIZE { cx = w, cy = h }, 0, out hbmp);
            }
            if (hbmp == IntPtr.Zero) throw new Exception("no thumbnail");
            using (Bitmap src = Image.FromHbitmap(hbmp)) {
                using (Bitmap dst = new Bitmap(src.Width, src.Height, PixelFormat.Format24bppRgb)) {
                    using (Graphics gr = Graphics.FromImage(dst)) {
                        gr.Clear(Color.Black);
                        gr.DrawImage(src, 0, 0, src.Width, src.Height);
                    }
                    ImageCodecInfo jpg = null;
                    foreach (ImageCodecInfo c in ImageCodecInfo.GetImageEncoders())
                        if (c.MimeType == "image/jpeg") jpg = c;
                    EncoderParameters ep = new EncoderParameters(1);
                    ep.Param[0] = new EncoderParameter(System.Drawing.Imaging.Encoder.Quality, 85L);
                    dst.Save(outPath, jpg, ep);
                }
            }
        } finally { if (hbmp != IntPtr.Zero) DeleteObject(hbmp); }
    }
}
"@ -ReferencedAssemblies System.Drawing

$items = [IO.File]::ReadAllText($List, [Text.Encoding]::UTF8) | ConvertFrom-Json
$fail = 0
for ($i = 0; $i -lt $items.Count; $i++) {
    $it = $items[$i]
    try {
        $tmp = $it.out + '.tmp.jpg'
        if (Test-Path -LiteralPath $tmp) { Remove-Item -LiteralPath $tmp -Force }
        [ShellThumb]::Save($it.in, $tmp, $W, $H)
        Move-Item -LiteralPath $tmp -Destination $it.out -Force
        Write-Output ("done " + $i)
    } catch {
        $fail++
        Write-Output ("FAIL " + $i + " " + $_.Exception.Message)
    }
}
if ($fail -gt 0) { exit 1 }
