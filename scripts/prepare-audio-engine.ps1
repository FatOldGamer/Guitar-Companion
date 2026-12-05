#Requires -Version 7.0
[CmdletBinding()]
param()

$ErrorActionPreference = 'Stop'
if (!$IsWindows -or [System.Runtime.InteropServices.RuntimeInformation]::OSArchitecture -ne 'X64') {
    throw 'Deze audiobundel is bedoeld voor Windows x64.'
}

$projectRoot = Split-Path -Parent $PSScriptRoot
$audioDirectory = Join-Path $projectRoot '.local/audio-transcription'
$downloads = Join-Path $audioDirectory 'downloads'
$runtime = Join-Path $audioDirectory 'runtime'
$licences = Join-Path $runtime 'licenses'
$null = New-Item -ItemType Directory -Force -Path $downloads, $runtime, $licences

$engineVersion = '0.9.7'
$engineRevision = 'b913f2e4cfc731eb97712af5545d80f3dbd68cad'
$engineAsset = "audio-v$engineVersion-bin-windows-x64-vulkan-portable.zip"
$engineSource = "https://github.com/0xShug0/audio.cpp/releases/download/v$engineVersion/$engineAsset"
$engineSha = '8adbafdc9156f6ed5b5e2d15c9e4ece773f5b21a532ff3e28f106b5e5222ae36'
$modelRevision = '1b2445c0e3bcf41ea5fa60fd9e3e722075eb45b1'
$modelName = 'dettato-f16.gguf'
$modelSource = "https://huggingface.co/audio-cpp/audio.cpp-gguf/resolve/$modelRevision/Dettato-GGUF/$modelName"
$modelSha = 'cf43934f7b55d8e09b0d65bd2a5a86d63d9849c0aeb7df8b07364a4e45fb36e5'

function Get-VerifiedDownload([string] $Url, [string] $Destination, [string] $Sha256) {
    if ((Test-Path -LiteralPath $Destination -PathType Leaf) -and
        (Get-FileHash -LiteralPath $Destination -Algorithm SHA256).Hash -eq $Sha256) { return }
    $pending = "$Destination.$PID.part"
    try {
        curl.exe --fail --location --silent --show-error --retry 2 --connect-timeout 20 --max-time 300 --output $pending $Url
        if ($LASTEXITCODE -ne 0) { throw "Download is mislukt voor $Url." }
        if ((Get-FileHash -LiteralPath $pending -Algorithm SHA256).Hash -ne $Sha256) {
            throw "De download van $Url wijkt af van de gepubliceerde SHA-256."
        }
        Move-Item -LiteralPath $pending -Destination $Destination -Force
    } finally {
        if (Test-Path -LiteralPath $pending -PathType Leaf) { Remove-Item -LiteralPath $pending -Force }
    }
}

function Copy-VerifiedEntry([IO.Compression.ZipArchiveEntry] $Entry, [string] $Destination) {
    if (!$Entry -or $Entry.Length -eq 0) { throw "Bestand ontbreekt in het gepubliceerde pakket voor $Destination." }
    $stream = $Entry.Open()
    try { $expectedHash = (Get-FileHash -InputStream $stream -Algorithm SHA256).Hash }
    finally { $stream.Dispose() }
    if ((Test-Path -LiteralPath $Destination -PathType Leaf) -and
        (Get-FileHash -LiteralPath $Destination -Algorithm SHA256).Hash -eq $expectedHash) { return }
    [IO.Compression.ZipFileExtensions]::ExtractToFile($Entry, $Destination, $true)
}

$package = Join-Path $downloads $engineAsset
$modelDownload = Join-Path $downloads $modelName
$modelFile = Join-Path $runtime $modelName
Get-VerifiedDownload $engineSource $package $engineSha
Get-VerifiedDownload $modelSource $modelDownload $modelSha
if (!(Test-Path -LiteralPath $modelFile -PathType Leaf) -or
    (Get-FileHash -LiteralPath $modelFile -Algorithm SHA256).Hash -ne $modelSha) {
    Copy-Item -LiteralPath $modelDownload -Destination $modelFile -Force
}

$binaryNames = @(
    'audiocpp_cli.exe', 'ggml.dll', 'ggml-base.dll', 'ggml-vulkan.dll',
    'ggml-cpu-x64.dll', 'ggml-cpu-sse42.dll', 'ggml-cpu-sandybridge.dll', 'ggml-cpu-haswell.dll',
    'ggml-cpu-skylakex.dll', 'ggml-cpu-cannonlake.dll', 'ggml-cpu-cascadelake.dll',
    'ggml-cpu-icelake.dll', 'ggml-cpu-alderlake.dll', 'msvcp140.dll', 'msvcp140_1.dll',
    'msvcp140_2.dll', 'msvcp140_atomic_wait.dll', 'msvcp140_codecvt_ids.dll',
    'vcruntime140.dll', 'vcruntime140_1.dll', 'vcruntime140_threads.dll', 'vcomp140.dll'
)
$archive = [IO.Compression.ZipFile]::OpenRead($package)
try {
    foreach ($name in $binaryNames) { Copy-VerifiedEntry ($archive.GetEntry($name)) (Join-Path $runtime $name) }
    Copy-VerifiedEntry ($archive.GetEntry('LICENSE')) (Join-Path $licences 'AudioCPP-LICENSE.txt')
} finally {
    $archive.Dispose()
}

$vendorRoot = "https://raw.githubusercontent.com/0xShug0/audio.cpp/$engineRevision/external"
$vendorNotices = [ordered]@{
    'cJSON-LICENSE.txt' = 'cJSON/LICENSE'
    'cpp-httplib-LICENSE.txt' = 'cpp-httplib/LICENSE'
    'ggml-LICENSE.txt' = 'ggml/LICENSE'
    'libyaml-LICENSE.txt' = 'libyaml/License'
    'lz4-LICENSE.txt' = 'lz4/LICENSE'
    'sentencepiece-LICENSE.txt' = 'sentencepiece/LICENSE'
    'sentencepiece-absl-LICENSE.txt' = 'sentencepiece/third_party/absl/LICENSE'
    'sentencepiece-darts-LICENSE.txt' = 'sentencepiece/third_party/darts_clone/LICENSE'
    'sentencepiece-esaxx-LICENSE.txt' = 'sentencepiece/third_party/esaxx/LICENSE'
    'sentencepiece-protobuf-lite-LICENSE.txt' = 'sentencepiece/third_party/protobuf-lite/LICENSE'
    'utf8proc-LICENSE.md' = 'utf8proc/LICENSE.md'
}
$noticeSources = [ordered]@{
    'Dettato-LICENSE.txt' = 'https://raw.githubusercontent.com/kobimusic/dettato/51ade0f/LICENSE'
    'Dettato-NOTICE.txt' = 'https://raw.githubusercontent.com/kobimusic/dettato/51ade0f/NOTICE'
}
foreach ($entry in $vendorNotices.GetEnumerator()) { $noticeSources[$entry.Key] = "$vendorRoot/$($entry.Value)" }
foreach ($entry in $noticeSources.GetEnumerator()) {
    $destination = Join-Path $licences $entry.Key
    $pending = "$destination.$PID.part"
    try {
        curl.exe --fail --location --silent --show-error --retry 2 --connect-timeout 20 --max-time 60 --output $pending $entry.Value
        if ($LASTEXITCODE -ne 0 -or (Get-Item -LiteralPath $pending).Length -lt 100) {
            throw "Licentietekst ontbreekt voor $($entry.Key)."
        }
        Move-Item -LiteralPath $pending -Destination $destination -Force
    } finally {
        if (Test-Path -LiteralPath $pending -PathType Leaf) { Remove-Item -LiteralPath $pending -Force }
    }
}

$licenceNote = @"
Guitarist Companion sluit de volgende lokale herkenningsonderdelen in:

- audio.cpp $engineVersion, ShugoAI LLC, Apache-2.0.
  Bron: https://github.com/0xShug0/audio.cpp/tree/$engineRevision
  Binary: $engineSource
- Dettato and model weights, KobiMusic / Nathan Mills, Apache-2.0.
  Bron: https://github.com/kobimusic/dettato
  GGUF-conversie: $modelSource
  De licenties van trainingsdatasets staan op de oorspronkelijke modelkaarten.
- De licentieteksten van de opgenomen opensource-afhankelijkheden staan naast dit overzicht.
- De Visual C++-runtimebestanden komen uit hetzelfde ongewijzigde upstream Windows-pakket.
  Voorwaarden: https://visualstudio.microsoft.com/license-terms/vs2022-cruntime/
  Lijst met herdistribueerbare bestanden: https://learn.microsoft.com/cpp/windows/redistributable-files
"@
$licenceNote | Set-Content -LiteralPath (Join-Path $licences 'Bronnen.txt') -Encoding utf8

$allowed = @($binaryNames) + @($modelName, 'licenses/AudioCPP-LICENSE.txt', 'licenses/Bronnen.txt') +
    @($noticeSources.Keys | ForEach-Object { "licenses/$_" })
$files = @(foreach ($relative in ($allowed | Sort-Object)) {
    $entry = Get-Item -LiteralPath (Join-Path $runtime $relative)
    [ordered]@{ path = $relative; bytes = $entry.Length; sha256 = (Get-FileHash -LiteralPath $entry.FullName -Algorithm SHA256).Hash.ToLowerInvariant() }
})
$manifestFile = Join-Path $runtime 'manifest.json'
$pendingManifest = "$manifestFile.$PID.part"
[ordered]@{
    schemaVersion = 1; platform = 'win32-x64'; engine = 'audio.cpp'; version = $engineVersion
    executable = 'audiocpp_cli.exe'; model = $modelName; backends = @('cpu', 'vulkan')
    engineSource = $engineSource; engineSha256 = $engineSha; engineRevision = $engineRevision
    modelSource = $modelSource; modelSha256 = $modelSha; modelRevision = $modelRevision
    licenseComplete = $true; files = $files
} | ConvertTo-Json -Depth 5 | Set-Content -LiteralPath $pendingManifest -Encoding utf8
Move-Item -LiteralPath $pendingManifest -Destination $manifestFile -Force
Write-Output "$($files.Count) bestanden gecontroleerd in $runtime."
