#Requires -Version 7.0
param([Parameter(Mandatory)][string]$Executable, [Parameter(Mandatory)][string]$Version, [Parameter(Mandatory)][string]$Output, [ValidateRange(1,10)][int]$Runs = 3)
$ErrorActionPreference = 'Stop'
Add-Type -TypeDefinition @'
using System;
using System.Collections.Generic;
using System.Runtime.InteropServices;
using System.Text;
public static class StartupWindows {
  private delegate bool Visit(IntPtr hwnd, IntPtr param);
  [DllImport("user32.dll")] private static extern bool EnumWindows(Visit callback, IntPtr param);
  [DllImport("user32.dll")] private static extern bool IsWindowVisible(IntPtr hwnd);
  [DllImport("user32.dll")] private static extern uint GetWindowThreadProcessId(IntPtr hwnd, out uint pid);
  [DllImport("user32.dll", CharSet=CharSet.Unicode)] private static extern int GetWindowText(IntPtr hwnd, StringBuilder buffer, int size);
  [DllImport("user32.dll", CharSet=CharSet.Unicode)] private static extern int GetClassName(IntPtr hwnd, StringBuilder buffer, int size);
  [DllImport("user32.dll")] private static extern bool GetWindowRect(IntPtr hwnd, out Rect r);
  [StructLayout(LayoutKind.Sequential)] private struct Rect { public int Left, Top, Right, Bottom; }
  public class Item { public uint Pid; public string Title, Class; public int Width, Height; }
  public static Item[] List() {
    var items = new List<Item>();
    EnumWindows(delegate(IntPtr hwnd, IntPtr param) {
      Rect r;
      if (!IsWindowVisible(hwnd) || !GetWindowRect(hwnd, out r) || r.Right-r.Left<200 || r.Bottom-r.Top<130) return true;
      uint pid;
      GetWindowThreadProcessId(hwnd, out pid);
      var title = new StringBuilder(512);
      var klass = new StringBuilder(128);
      GetWindowText(hwnd, title, title.Capacity);
      GetClassName(hwnd, klass, klass.Capacity);
      items.Add(new Item { Pid=pid, Title=title.ToString(), Class=klass.ToString(), Width=r.Right-r.Left, Height=r.Bottom-r.Top });
      return true;
    }, IntPtr.Zero);
    return items.ToArray();
  }
}
'@
$file = (Resolve-Path -LiteralPath $Executable).Path
$hash = (Get-FileHash -LiteralPath $file -Algorithm SHA256).Hash.ToLowerInvariant()
$outDir = New-Item -ItemType Directory -Force -Path $Output
$samples = foreach ($index in 1..$Runs) {
    $report = Join-Path $outDir.FullName "run-$index"
    $null = New-Item -ItemType Directory -Path $report
    $existing = @([StartupWindows]::List().Pid)
    $watch = [Diagnostics.Stopwatch]::StartNew()
    $process = Start-Process -FilePath $file -ArgumentList "--self-test --visible-tool-windows --force-device-scale-factor=1 --accept-audit-d31-layout --smoke-out=`"$report`"" -WorkingDirectory (Split-Path -Parent $file) -WindowStyle Hidden -PassThru
    $splashMs = $null
    $splashClass = $null
    $splashSize = $null
    $mainMs = $null
    $mainPid = $null
    while ($watch.Elapsed.TotalSeconds -lt 240 -and !$process.HasExited) {
        foreach ($window in [StartupWindows]::List()) {
            if ($window.Pid -eq $process.Id -and $window.Class -eq 'NSISBGImage' -and $null -eq $splashMs) {
                $splashMs = $watch.ElapsedMilliseconds
                $splashClass = $window.Class
                $splashSize = @($window.Width,$window.Height)
            }
            if ($window.Pid -notin $existing -and $window.Title -eq "Guitarist Companion $Version" -and $window.Class -eq 'Chrome_WidgetWin_1') {
                $mainMs = $watch.ElapsedMilliseconds
                $mainPid = $window.Pid
                break
            }
        }
        if ($null -ne $mainMs) { break }
        Start-Sleep -Milliseconds 50
    }
    try {
        if (!$process.WaitForExit(360000)) { throw "Opstartproef $index heeft de test niet afgerond." }
        if ($process.ExitCode -ne 0 -or $null -eq $mainMs) { throw "Geen geslaagde zichtbare start in proef $index." }
        [pscustomobject]@{ run = $index; nativeSplashMs = $splashMs; nativeSplashClass = $splashClass; nativeSplashSize = $splashSize; visibleMainMs = $mainMs; mainPid = $mainPid; exitCode = $process.ExitCode; report = "run-$index" }
    } finally {
        if (!$process.HasExited) { $process.Kill($true) }
        $process.Dispose()
    }
}
$durations = @($samples.visibleMainMs | Sort-Object)
$median = ($durations[[math]::Floor(($Runs-1)/2)] + $durations[[math]::Ceiling(($Runs-1)/2)]) / 2
if ((Get-FileHash -LiteralPath $file -Algorithm SHA256).Hash.ToLowerInvariant() -ne $hash) { throw 'De portable is gewijzigd tijdens de opstartproef.' }
[pscustomobject]@{
    status = 'passed'; executable = $file; version = $Version; bytes = (Get-Item -LiteralPath $file).Length; sha256 = $hash
    measurement = 'Vanaf starten portable tot zichtbaar hoofdvenster, dezelfde D31-route als 0.6d.20.'
    cache = 'Elke start gebruikt een nieuw proces en leeg tijdelijk Electron-profiel. Windows-bestandscache en beveiligingscache zijn niet geleegd. Geen andere acceptatieproeven tegelijk gestart.'
    medianMs = $median
    comparison = @(
        @{ version = '0.6d.16'; medianMs = 31400; deltaMs = $median - 31400; context = 'Eerder opgegeven ijkpunt' }
        @{ version = '0.6d.20'; medianMs = 41950; deltaMs = $median - 41950; context = 'Gelijktijdige belasting' }
        @{ version = '0.6d.20'; medianMs = 27498; deltaMs = $median - 27498; context = 'Eén rustige start' }
    )
    samples = @($samples)
} | ConvertTo-Json -Depth 5 | Set-Content -LiteralPath (Join-Path $outDir.FullName 'startup.json') -Encoding utf8
