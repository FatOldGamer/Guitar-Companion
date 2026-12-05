#Requires -Version 7.0
[CmdletBinding()]
param(
    [Parameter(Mandatory)] [string] $Portable,
    [Parameter(Mandatory)] [string] $Output,
    [string] $Checksums,
    [ValidateNotNullOrEmpty()]
    [ValidateSet('harmony', 'chord-flow', 'tonality', 'style', 'tools', 'wheel', 'genre', 'bouwstenen', 'repertoire', 'kleurbeelden', 'd31-layout', 'd32-chords', 'd33-leesbaarheid', 'd34-kleurmeting', 'd35-tab', 'd35-voorbewerking', 'd36-ui', 'd37-pdf', 'd37-debussy', 'paganini', 'd38-editor', 'invoegritme', 'music-clipboard', 'recording-expansion', 'pdf-nieuwe-proef', 'audio-wav', 'audio-mp3', 'audio-meerpartijen', 'audio-rock', 'audio-rock-68', 'audio-orchestra', 'audio-solo', 'audio-solo-anker', 'audio-solo-publiek', 'silent-passage')]
    [string[]] $Case,
    [string] $ColourPlan,
    [string] $RecognitionPlan,
    [ValidatePattern('^[a-zA-Z0-9][a-zA-Z0-9-]*\.json$')]
    [string] $ToolsReport = 'd29-gereedschappen.json',
    [ValidateRange(10, 1800)] [int] $TimeoutSeconds = 240,
    [switch] $Batch,
    [ValidateRange(1,12)] [int] $MaxConcurrent = 3,
    [switch] $MeasureStartup
)

$ErrorActionPreference = 'Stop'

function Get-UtcStamp { [DateTimeOffset]::UtcNow.ToString('o') }

function Get-ExpectedHash([string] $Path, [string] $Filename) {
    $namePattern = [regex]::Escape($Filename)
    $lines = @(Select-String -LiteralPath $Path -Pattern "^([a-f0-9]{64})[ `t]+\*?$namePattern[ `t]*$")
    if ($lines.Count -ne 1) { throw "Verwacht precies één SHA-256 voor $Filename in $Path." }
    $lines[0].Matches[0].Groups[1].Value.ToLowerInvariant()
}

function Save-Evidence {
    $pending = $evidencePath + '.tmp'
    $evidence | ConvertTo-Json -Depth 10 | Set-Content -LiteralPath $pending -Encoding utf8
    # Een lezer kan de bestaande versie tijdens een Windows-vervanging kort openhouden.
    for ($attempt = 0; $attempt -lt 30; $attempt++) {
        try {
            [System.IO.File]::Move($pending, $evidencePath, $true)
            return
        } catch {
            $failure = $_.Exception.InnerException ?? $_.Exception
            if ($attempt -eq 29 -or ($failure -isnot [System.IO.IOException] -and $failure -isnot [System.UnauthorizedAccessException])) { throw }
            Start-Sleep -Milliseconds 150
        }
    }
}

function Read-CaseReports($Record, $ReportNames) {
    foreach ($filename in $ReportNames) {
        $relative = Join-Path $Record.id $filename
        $reportPath = Join-Path $runDirectory $relative
        if (!(Test-Path -LiteralPath $reportPath -PathType Leaf)) {
            [ordered]@{ file = $relative; status = 'missing'; visible = $null }
            continue
        }
        try {
            $report = Get-Content -LiteralPath $reportPath -Raw | ConvertFrom-Json -AsHashtable
            [ordered]@{
                file = $relative; status = $report.status; visible = $report.visible
                version = $report.version; packaged = $report.packaged
            }
        } catch {
            [ordered]@{ file = $relative; status = 'unreadable'; visible = $null; error = $_.Exception.Message }
        }
    }
}

function Start-PortableCase([string] $Id, $Route) {
    $resultPath = Join-Path $runDirectory $Id
    $commandArguments = @('--self-test', '--visible-tool-windows', '--force-device-scale-factor=1') + $Route.arguments + @("--smoke-out=$resultPath")
    $record = [ordered]@{
        id = $Id; sha256 = $sha256; arguments = $commandArguments; output = $Id
        startedUtc = Get-UtcStamp; status = 'running'; visible = $null; exitCode = $null
        stdout = "$Id.stdout.log"; stderr = "$Id.stderr.log"; reports = @()
    }
    $evidence.cases += $record
    try {
        if (Test-Path -LiteralPath $resultPath) { throw "Kies een nieuwe testmap voor $Id." }
        $quoted = $commandArguments | ForEach-Object { '"' + $_ + '"' }
        $testProcess = Start-Process -FilePath $portablePath -ArgumentList ($quoted -join ' ') `
            -WorkingDirectory $portableDirectory -WindowStyle Hidden -PassThru `
            -RedirectStandardOutput (Join-Path $runDirectory $record.stdout) `
            -RedirectStandardError (Join-Path $runDirectory $record.stderr)
        $record.pid = $testProcess.Id
        [pscustomobject]@{
            process = $testProcess; record = $record; reportNames = $Route.reports
            deadline = [DateTimeOffset]::UtcNow.AddSeconds($TimeoutSeconds)
        }
    } catch {
        $record.status = 'failed'
        $record.error = $_.Exception.Message
        $record.finishedUtc = Get-UtcStamp
    } finally { Save-Evidence }
}

function Complete-PortableCase($Running) {
    $record = $Running.record
    $testProcess = $Running.process
    try {
        while (!$testProcess.WaitForExit(250) -and [DateTimeOffset]::UtcNow -lt $Running.deadline) { }
        if (!$testProcess.HasExited) { throw "Tijdslimiet van $TimeoutSeconds seconden verstreken." }
        $record.exitCode = $testProcess.ExitCode

        $reportDeadline = [DateTimeOffset]::UtcNow.AddSeconds(3)
        do {
            $record.reports = @(Read-CaseReports $record $Running.reportNames)
            $unfinished = @($record.reports | Where-Object { !$_.status -or $_.status -in 'missing','unreadable','running' })
            if ($unfinished.Count) { Start-Sleep -Milliseconds 150 }
        } while ($unfinished.Count -and [DateTimeOffset]::UtcNow -lt $reportDeadline)

        $record.visible = $record.reports[0].visible
        if ($record.exitCode -ne 0) { throw "Portable gestopt met afsluitcode $($record.exitCode)." }
        if ($record.visible -isnot [bool] -or !$record.visible) { throw 'Het vereiste zichtbare venster is niet bewezen.' }
        foreach ($report in $record.reports) {
            if ($report.status -ne 'passed') { throw "$($report.file) · resultaat $($report.status)." }
            if ($report.version -notin $versions) { throw "Verkeerde of ontbrekende versie in $($report.file)." }
            if ($null -ne $report.packaged -and $report.packaged -ne $true) { throw "Geen portable in $($report.file)." }
            $reportPath = Join-Path $runDirectory $report.file
            $proof = Get-Content -LiteralPath $reportPath -Raw | ConvertFrom-Json -AsHashtable
            $proof.portableExecutable = $portablePath
            $proof.portableSha256 = $sha256
            $proof | ConvertTo-Json -Depth 100 | Set-Content -LiteralPath $reportPath -Encoding utf8
            $report.portableSha256 = $sha256
        }
        $record.status = 'passed'
    } catch {
        $record.status = 'failed'
        $record.error = $_.Exception.Message
        if (!$testProcess.HasExited) {
            try { $testProcess.Kill($true); [void] $testProcess.WaitForExit(2000) }
            catch { $record.cleanupError = $_.Exception.Message }
        }
        if (!$record.reports.Count) { $record.reports = @(Read-CaseReports $record $Running.reportNames) }
        $record.visible = $record.reports[0].visible
    } finally {
        $testProcess.Dispose()
        $record.finishedUtc = Get-UtcStamp
        Save-Evidence
        Write-Host "$($record.id) · $($record.status)"
    }
}

$routes = @{
    harmony = @{ arguments = @('--accept-audit-d29-harmony'); reports = @('rock-akkoorden.json') }
    'chord-flow' = @{ arguments = @('--accept-audit-d10-chord-flow'); reports = @('opdracht-9-akkoordworkflow.json') }
    tonality = @{ arguments = @('--accept-audit-op7-op8'); reports = @('opdracht-7-8-desktop.json') }
    style = @{ arguments = @('--accept-audit-d10-style', '--d29-colors'); reports = @('stijl-proef.json', 'd29-themas.json') }
    tools = @{ arguments = @('--accept-audit-d29-tools'); reports = @($ToolsReport) }
    wheel = @{ arguments = @('--accept-audit-d10-proof'); reports = @('opdracht-11-desktop.json') }
    genre = @{ arguments = @('--accept-audit-d30-genre'); reports = @('d30-genrewissels.json') }
    bouwstenen = @{ arguments = @('--accept-audit-op14-style'); reports = @('opdracht-14-bouwstenen.json') }
    repertoire = @{ arguments = @('--accept-audit-d8'); reports = @('audit-d8.json') }
    'd31-layout' = @{ arguments = @('--accept-audit-d31-layout'); reports = @('d31-opmaak.json') }
    'd32-chords' = @{ arguments = @('--accept-audit-d32-chords'); reports = @('audit-d32-chords.json') }
    'd33-leesbaarheid' = @{ arguments = @('--accept-audit-d33-reading'); reports = @('d33-leesbaarheid.json') }
    'd34-kleurmeting' = @{ arguments = @('--accept-audit-d34-palette'); reports = @('d34-kleurmeting.json') }
    'd35-tab' = @{ arguments = @('--accept-audit-d35-pdf'); reports = @('audit-tab-preview.json') }
    'd35-voorbewerking' = @{ arguments = @('--accept-audit-d35-pdf','--d35-pdf-default-tab','--d35-pdf-faint-layout','--d35-pdf-scan-preparation'); reports = @('audit-tab-preview.json') }
    'd36-ui' = @{ arguments = @('--accept-audit-d34-palette','--d36-painted-contrast','--d36-require-readable'); reports = @('d34-kleurmeting.json','d36-werkelijk-contrast.json','d36-bereikbaarheid.json') }
    'd37-pdf' = @{ arguments = @('--accept-audit-d37-pdf'); reports = @('audit-d37-pdf.json') }
    'd37-debussy' = @{ arguments = @('--accept-audit-d35-pdf'); reports = @('audit-debussy-preview.json') }
    'paganini' = @{ arguments = @('--accept-audit-paganini'); reports = @('audit-paganini.json') }
    'd38-editor' = @{ arguments = @('--accept-audit-d38-editor'); reports = @('audit-d38-editor.json') }
    'invoegritme' = @{ arguments = @('--accept-audit-note-insertion'); reports = @('audit-note-insertion.json') }
    'music-clipboard' = @{ arguments = @('--accept-audit-music-clipboard'); reports = @('audit-music-clipboard.json') }
    'recording-expansion' = @{ arguments = @('--accept-audit-recording-expansion'); reports = @('audit-recording-expansion.json') }
    'pdf-nieuwe-proef' = @{ arguments = @('--accept-audit-d35-pdf'); reports = @('herkenning.json') }
    'audio-wav' = @{ arguments = @('--accept-audit-audio-transcription'); reports = @('audit-audio-transcription.json') }
    'audio-mp3' = @{ arguments = @('--accept-audit-audio-transcription','--audio-auto-tempo','--audio-cancel'); reports = @('audit-audio-transcription.json') }
    'audio-meerpartijen' = @{ arguments = @('--accept-audit-audio-transcription'); reports = @('audit-audio-transcription.json') }
    'audio-rock' = @{ arguments = @('--accept-audit-audio-transcription','--audio-profile=rock','--audio-auto-tempo','--audio-infer-meter'); reports = @('audit-audio-transcription.json') }
    'audio-rock-68' = @{ arguments = @('--accept-audit-audio-transcription','--audio-profile=rock','--audio-auto-tempo','--audio-infer-meter','--audio-audit-6-8'); reports = @('audit-audio-transcription.json') }
    'audio-orchestra' = @{ arguments = @('--accept-audit-audio-transcription','--audio-profile=orchestra','--audio-auto-tempo'); reports = @('audit-audio-transcription.json') }
    'audio-solo' = @{ arguments = @('--accept-audit-audio-transcription','--audio-profile=solo-violin','--audio-auto-tempo'); reports = @('audit-audio-transcription.json') }
    'audio-solo-anker' = @{ arguments = @('--accept-audit-audio-transcription','--audio-profile=solo-violin','--audio-auto-tempo'); reports = @('audit-audio-transcription.json') }
    'audio-solo-publiek' = @{ arguments = @('--accept-audit-audio-transcription','--audio-profile=solo-violin','--audio-auto-tempo'); reports = @('audit-audio-transcription.json') }
    'silent-passage' = @{ arguments = @(); reports = @('silent-passage.json') }
}

if ($ColourPlan) {
    $plan = (Resolve-Path -LiteralPath $ColourPlan).ProviderPath
    $routes.kleurbeelden = @{
        arguments = @('--accept-audit-d10-style', "--b6-preview=$plan")
        reports = @('stijl-proef.json', 'b6-kleurvoorstellen.json')
    }
}

$portablePath = (Resolve-Path -LiteralPath $Portable).ProviderPath
$portableName = Split-Path -Leaf $portablePath
$portableDirectory = Split-Path -Parent $portablePath
$versions = @{
    'Guitarist-Companion-0.6d.11-stap-0-Portable.exe' = @('0.6d.11-stap-0', '0.6.0-d.11-step.0')
    'Guitarist-Companion-0.6d.11-Portable.exe' = @('0.6d.11', '0.6.0-d.11')
    'Guitarist-Companion-0.6d.11-opmaak-Portable.exe' = @('0.6d.11-opmaak','0.6.0-d.11-layout.0')
    'Guitarist-Companion-0.6d.12-Portable.exe' = @('0.6d.12','0.6.0-d.12')
    'Guitarist-Companion-0.6d.13-Portable.exe' = @('0.6d.13','0.6.0-d.13')
    'Guitarist-Companion-0.6d.14-Portable.exe' = @('0.6d.14','0.6.0-d.14')
    'Guitarist-Companion-0.6d.15-Portable.exe' = @('0.6d.15','0.6.0-d.15')
    'Guitarist-Companion-0.6d.16-Portable.exe' = @('0.6d.16','0.6.0-d.16')
    'Guitarist-Companion-0.6d.17-Portable.exe' = @('0.6d.17','0.6.0-d.17')
    'Guitarist-Companion-0.6d.18-Portable.exe' = @('0.6d.18','0.6.0-d.18')
    'Guitarist-Companion-0.6d.19-Portable.exe' = @('0.6d.19','0.6.0-d.19')
    'Guitarist-Companion-0.6d.20-Portable.exe' = @('0.6d.20','0.6.0-d.20')
    'Guitarist-Companion-0.6d.21-Portable.exe' = @('0.6d.21','0.6.0-d.21')
    'Guitarist-Companion-0.6d.22-Portable.exe' = @('0.6d.22','0.6.0-d.22')
    'Guitarist-Companion-0.6d.23-Portable.exe' = @('0.6d.23','0.6.0-d.23')
    'Guitarist-Companion-0.6d.24-Portable.exe' = @('0.6d.24','0.6.0-d.24')
    'Guitarist-Companion-0.6d.25-Portable.exe' = @('0.6d.25','0.6.0-d.25')
    'Guitarist-Companion-0.6d.26-Portable.exe' = @('0.6d.26','0.6.0-d.26')
    'Guitarist-Companion-0.6d.27-Portable.exe' = @('0.6d.27','0.6.0-d.27')
    'Guitarist-Companion-0.6d.28-Portable.exe' = @('0.6d.28','0.6.0-d.28')
    'Guitarist-Companion-0.6d.29-Portable.exe' = @('0.6d.29','0.6.0-d.29')
}[$portableName]
if (!$versions) { throw 'Kies een ondersteunde portable van Guitarist Companion.' }
if (!$Case) {
    $Case = @('harmony', 'chord-flow', 'tonality', 'style', 'tools', 'wheel')
    if ($versions[0] -ne '0.6d.11-stap-0') { $Case += @('genre', 'bouwstenen', 'repertoire') }
    if ($versions[0] -in '0.6d.12','0.6d.13','0.6d.14','0.6d.15','0.6d.16','0.6d.17') { $Case += @('d31-layout','d32-chords') }
    if ($versions[0] -in '0.6d.13','0.6d.14','0.6d.15','0.6d.16','0.6d.17') { $Case += @('d33-leesbaarheid','d34-kleurmeting') }
    if ($versions[0] -in '0.6d.14','0.6d.15','0.6d.16','0.6d.17' -and $env:GC_D36_PREVIOUS_COLOUR -and $env:GC_D36_REACHABILITY_INPUT) { $Case += 'd36-ui' }
    if ($versions[0] -in '0.6d.15','0.6d.16','0.6d.17' -and $env:GC_D37_PDF_LARGE -and $env:GC_D37_PDF_EXPORT -and $env:GC_D37_PDF_EXPORT_PAGE) { $Case += 'd37-pdf' }
}
if ($versions[0] -in '0.6d.12','0.6d.13','0.6d.14','0.6d.15','0.6d.16','0.6d.17') { $routes.style.arguments += '--d31-fixed-viewport' }
if ($versions[0] -in '0.6d.14','0.6d.15','0.6d.16','0.6d.17') { $routes.'d32-chords'.arguments += '--d36-locks' }
if ($versions[0] -in '0.6d.17','0.6d.18','0.6d.19','0.6d.20','0.6d.21','0.6d.22','0.6d.23','0.6d.24','0.6d.25','0.6d.26','0.6d.27','0.6d.28','0.6d.29') { $routes.'d35-tab'.arguments += @('--d35-pdf-default-tab','--d35-pdf-faint-layout') }
if ($Case -contains 'silent-passage') {
    $project = $env:GC_SILENT_PASSAGE_PROJECT
    if (!$project -or !(Test-Path -LiteralPath $project -PathType Leaf)) { throw 'Geef het opgeslagen 6/8-rockproject op voor de afspeelproef.' }
    $routes.'silent-passage'.arguments = @("--accept-silent-passage=$((Resolve-Path -LiteralPath $project).ProviderPath)", '--silent-passage-synth')
}
if ($Case -contains 'kleurbeelden' -and !$ColourPlan) { throw 'Geef het ontwerp-kleurplan mee voor de kleurbeelden.' }
if (($Case -contains 'd34-kleurmeting' -or $Case -contains 'd36-ui') -and (!$env:GC_D34_COLOUR_IMPLEMENTATION -or !(Test-Path -LiteralPath $env:GC_D34_COLOUR_IMPLEMENTATION -PathType Leaf))) {
    throw 'De kleurmeting vereist het register met de toegepaste kleuren.'
}
if ($Case -contains 'd36-ui') {
    foreach ($baseline in $env:GC_D36_PREVIOUS_COLOUR, $env:GC_D36_REACHABILITY_INPUT) {
        if (!$baseline -or !(Test-Path -LiteralPath $baseline -PathType Leaf)) { throw 'De D36-proef vereist het kleur- en bereikregister van 0.6d.13.' }
    }
}
if ($Case -contains 'repertoire') {
    foreach ($fixture in $env:GC_D5_PDF_PROJECT, $env:GC_D6_SCAN_PDF) {
        if (!$fixture -or !(Test-Path -LiteralPath $fixture -PathType Leaf)) { throw 'De repertoireproef vereist een project met vier partijen en de Amazing Grace-scan.' }
    }
}
foreach ($scanCase in @('d35-tab','d35-voorbewerking') | Where-Object { $Case -contains $_ }) {
    if (!$env:GC_D6_SCAN_PDF -or !(Test-Path -LiteralPath $env:GC_D6_SCAN_PDF -PathType Leaf)) { throw 'De PDF-voorbeeldproef vereist de Amazing Grace-scan.' }
    $routes[$scanCase].arguments += "--d35-pdf-preview=$((Resolve-Path -LiteralPath $env:GC_D6_SCAN_PDF).ProviderPath)"
}
if ($Case -contains 'd37-debussy') {
    if (!$env:GC_D37_DEBUSSY_PDF -or !(Test-Path -LiteralPath $env:GC_D37_DEBUSSY_PDF -PathType Leaf)) { throw 'De Debussy-proef vereist de originele PDF.' }
    $routes.'d37-debussy'.arguments += "--d35-pdf-debussy=$((Resolve-Path -LiteralPath $env:GC_D37_DEBUSSY_PDF).ProviderPath)"
}
if ($Case -contains 'paganini') {
    if (!$env:GC_PAGANINI_PDF -or !(Test-Path -LiteralPath $env:GC_PAGANINI_PDF -PathType Leaf)) { throw 'De Paganini-proef vereist de originele PDF.' }
    $routes.paganini.arguments += "--paganini-pdf=$((Resolve-Path -LiteralPath $env:GC_PAGANINI_PDF).ProviderPath)"
}
if ($Case -contains 'pdf-nieuwe-proef') {
    if (!$RecognitionPlan -or !(Test-Path -LiteralPath $RecognitionPlan -PathType Leaf)) { throw 'De herkenningsproef vereist een vooraf geregistreerde PDF-selectie.' }
    $routes.'pdf-nieuwe-proef'.arguments += "--d35-pdf-cases=$((Resolve-Path -LiteralPath $RecognitionPlan).ProviderPath)"
}
$audioFixtures = [ordered]@{
    'audio-wav' = $env:GC_AUDIO_TEST_WAV
    'audio-mp3' = $env:GC_AUDIO_TEST_MP3
    'audio-meerpartijen' = $env:GC_AUDIO_TEST_ENSEMBLE
    'audio-rock' = $env:GC_AUDIO_TEST_ROCK
    'audio-rock-68' = $env:GC_AUDIO_TEST_ROCK_68
    'audio-orchestra' = $env:GC_AUDIO_TEST_ORCHESTRA
    'audio-solo' = $env:GC_AUDIO_TEST_SOLO
    'audio-solo-anker' = $env:GC_AUDIO_TEST_SOLO
    'audio-solo-publiek' = $env:GC_AUDIO_TEST_SOLO_PUBLIEK
}
foreach ($audioCase in $audioFixtures.Keys | Where-Object { $Case -contains $_ }) {
    $audioFixture = $audioFixtures[$audioCase]
    if (!$audioFixture -or !(Test-Path -LiteralPath $audioFixture -PathType Leaf)) { throw "De proef $audioCase vereist een echte lokale audio-opname." }
    $audioPath = (Resolve-Path -LiteralPath $audioFixture).ProviderPath
    $routes[$audioCase].arguments += "--audio-transcription-fixture=$audioPath"
    if ($versions[0] -in '0.6d.28','0.6d.29') { $routes[$audioCase].arguments += '--audio-audit-raw' }
    if ($audioCase -eq 'audio-solo-anker') {
        $anchor = $env:GC_AUDIO_TEST_SOLO_DOWNBEAT
        if (!$anchor) {
            $reference = Get-Content -LiteralPath (Join-Path (Split-Path -Parent $audioPath) 'verwacht.json') -Raw | ConvertFrom-Json
            if ($null -eq $reference.rhythm.firstDownbeatSeconds) { throw 'Geef de eerste volle maat van de vioolopname op in seconden.' }
            $anchor = ([double] $reference.rhythm.firstDownbeatSeconds).ToString('0.000', [CultureInfo]::InvariantCulture)
        }
        $routes[$audioCase].arguments += "--audio-first-downbeat=$anchor"
    }
}
if (!$Checksums) { $Checksums = Join-Path $portableDirectory 'SHA256SUMS.txt' }
$checksumsPath = (Resolve-Path -LiteralPath $Checksums).ProviderPath
$expected = Get-ExpectedHash $checksumsPath $portableName
$runDirectory = $ExecutionContext.SessionState.Path.GetUnresolvedProviderPathFromPSPath($Output)
if (Test-Path -LiteralPath $runDirectory) { throw 'Kies een nieuwe testmap voor deze uitvoering.' }

# Houd het gecontroleerde programma als leesbestand open totdat alle processen klaar zijn.
$binary = [System.IO.File]::Open($portablePath, 'Open', 'Read', 'Read')
$evidencePath = $null
try {
    $sha256 = (Get-FileHash -InputStream $binary -Algorithm SHA256).Hash.ToLowerInvariant()
    if ($sha256 -ne $expected) { throw 'De portable wijkt af van SHA256SUMS.txt. Er is geen proef gestart.' }
    [void] [System.IO.Directory]::CreateDirectory($runDirectory)
    $evidencePath = Join-Path $runDirectory 'step0-portable-manifest.json'
    $evidence = [ordered]@{
        status = 'running'; startedUtc = Get-UtcStamp; version = $versions[0]; executable = $portablePath
        checksums = $checksumsPath; sha256Before = $sha256; expectedSha256 = $expected; cases = @()
    }
    Save-Evidence
    if ($MeasureStartup) {
        try {
            & (Join-Path $PSScriptRoot 'measure-portable-startup.ps1') -Executable $portablePath -Version $versions[0] -Output (Join-Path $runDirectory 'opstart') -Runs 3
            $evidence.startup = Get-Content -LiteralPath (Join-Path $runDirectory 'opstart/startup.json') -Raw | ConvertFrom-Json -AsHashtable
        } catch { $evidence.startup = @{ status = 'failed'; error = $_.Exception.Message } }
        Save-Evidence
    }
    $runningCases = @()
    foreach ($id in ($Case.ToLowerInvariant() | Select-Object -Unique)) {
        $running = Start-PortableCase $id $routes[$id]
        if (!$running) { continue }
        if ($Batch) {
            $runningCases += $running
            if ($runningCases.Count -ge $MaxConcurrent) {
                Complete-PortableCase $runningCases[0]
                $runningCases = @($runningCases | Select-Object -Skip 1)
            }
            Start-Sleep -Seconds 1
        }
        else { Complete-PortableCase $running }
    }
    foreach ($running in $runningCases) { Complete-PortableCase $running }
    $binary.Position = 0
    $evidence.sha256After = (Get-FileHash -InputStream $binary -Algorithm SHA256).Hash.ToLowerInvariant()
    $startupValid = !$MeasureStartup -or ($evidence.startup.status -eq 'passed' -and $evidence.startup.sha256 -eq $sha256)
    $valid = $evidence.sha256After -eq $expected -and (Get-ExpectedHash $checksumsPath $portableName) -eq $expected -and $startupValid
    $evidence.status = if ($valid -and !($evidence.cases | Where-Object status -ne 'passed')) { 'passed' } else { 'failed' }
} catch {
    if ($evidencePath) { $evidence.status = 'failed'; $evidence.error = $_.Exception.Message }
    throw
} finally {
    $binary.Dispose()
    if ($evidencePath) { $evidence.finishedUtc = Get-UtcStamp; Save-Evidence }
}
if ($evidence.status -ne 'passed') { throw "Een of meer controles mislukten. Zie $evidencePath." }
Write-Host $evidencePath
