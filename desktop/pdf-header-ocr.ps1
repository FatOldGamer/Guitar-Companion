param([string] $Folder,[string] $Tessdata,[string] $Manifest)
$ErrorActionPreference = 'Stop'
[Console]::OutputEncoding = [Text.UTF8Encoding]::new($false)
Add-Type -TypeDefinition @'
using System;
using System.Runtime.InteropServices;
public static class ScoreText {
    [DllImport("kernel32.dll", CharSet=CharSet.Unicode, SetLastError=true)] public static extern IntPtr LoadLibrary(string path);
    [DllImport("libtesseract55.dll",CallingConvention=CallingConvention.Cdecl)] public static extern IntPtr TessBaseAPICreate();
    [DllImport("libtesseract55.dll",CallingConvention=CallingConvention.Cdecl)] public static extern int TessBaseAPIInit3(IntPtr api, byte[] data, byte[] language);
    [DllImport("libtesseract55.dll",CallingConvention=CallingConvention.Cdecl)] public static extern void TessBaseAPISetPageSegMode(IntPtr api, int mode);
    [DllImport("libtesseract55.dll",CallingConvention=CallingConvention.Cdecl)] public static extern bool TessBaseAPISetVariable(IntPtr api, string key, string value);
    [DllImport("libtesseract55.dll",CallingConvention=CallingConvention.Cdecl)] public static extern void TessBaseAPISetImage2(IntPtr api, IntPtr pix);
    [DllImport("libtesseract55.dll",CallingConvention=CallingConvention.Cdecl)] public static extern IntPtr TessBaseAPIGetUTF8Text(IntPtr api);
    [DllImport("libtesseract55.dll",CallingConvention=CallingConvention.Cdecl)] public static extern int TessBaseAPIMeanTextConf(IntPtr api);
    [DllImport("libtesseract55.dll",CallingConvention=CallingConvention.Cdecl)] public static extern void TessDeleteText(IntPtr text);
    [DllImport("libtesseract55.dll",CallingConvention=CallingConvention.Cdecl)] public static extern void TessBaseAPIDelete(IntPtr api);
    [DllImport("libleptonica-6.dll",CallingConvention=CallingConvention.Cdecl)] public static extern IntPtr pixReadMem(byte[] data, UIntPtr length);
    [DllImport("libleptonica-6.dll",CallingConvention=CallingConvention.Cdecl)] public static extern void pixDestroy(ref IntPtr pix);
    public static string Decode(IntPtr text) {
        int length = 0;
        if (text == IntPtr.Zero) return "";
        while (length < 8192 && Marshal.ReadByte(text,length) != 0) length++;
        if (length == 8192) throw new InvalidOperationException("OCR output limit");
        var buffer = new byte[length];
        Marshal.Copy(text,buffer,0,length);
        return System.Text.Encoding.UTF8.GetString(buffer);
    }
}
'@
foreach($dll in 'libwinpthread-1.dll','libgcc_s_seh-1.dll','libgomp-1.dll','libstdc++-6.dll','libleptonica-6.dll','libtesseract55.dll') {
    if ([ScoreText]::LoadLibrary((Join-Path $Folder $dll)) -eq [IntPtr]::Zero) { throw 'De lokale koptekstlezer kon niet worden geladen.' }
}
$api = [ScoreText]::TessBaseAPICreate()
if ($api -eq [IntPtr]::Zero) { throw 'De lokale koptekstlezer kon niet starten.' }
try {
    if ([ScoreText]::TessBaseAPIInit3($api,[Text.Encoding]::UTF8.GetBytes("$Tessdata`0"),[Text.Encoding]::ASCII.GetBytes("eng`0")) -ne 0) { throw 'De lokale koptekstlezer kon niet starten.' }
    $results = foreach ($job in (Get-Content -LiteralPath $Manifest -Raw | ConvertFrom-Json)) {
        [byte[]] $bytes = [IO.File]::ReadAllBytes((Join-Path $Folder $job.file))
        $pix = [ScoreText]::pixReadMem($bytes,[UIntPtr]::new([uint32]$bytes.Length))
        if ($pix -eq [IntPtr]::Zero) { continue }
        try {
            [ScoreText]::TessBaseAPISetPageSegMode($api,$job.mode)
            $whitelist = if ($job.field -eq 'tempo') { '0123456789' } else { '' }
            [void][ScoreText]::TessBaseAPISetVariable($api,'tessedit_char_whitelist',$whitelist)
            [ScoreText]::TessBaseAPISetImage2($api,$pix)
            $text = [ScoreText]::TessBaseAPIGetUTF8Text($api)
            try {
                [pscustomobject]@{Field=$job.field;Text=[ScoreText]::Decode($text);Confidence=[ScoreText]::TessBaseAPIMeanTextConf($api)}
            } finally { [ScoreText]::TessDeleteText($text) }
        } finally { [ScoreText]::pixDestroy([ref]$pix) }
    }
    ConvertTo-Json -InputObject @($results) -Compress
} finally { [ScoreText]::TessBaseAPIDelete($api) }
