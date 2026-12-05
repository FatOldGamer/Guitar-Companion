#Requires -Version 7.0
[CmdletBinding()]
param()

$ErrorActionPreference = 'Stop'
if (!$IsWindows -or [System.Runtime.InteropServices.RuntimeInformation]::OSArchitecture -ne 'X64') {
    throw 'Deze rockherkenning is bedoeld voor Windows x64.'
}

$root = Split-Path -Parent $PSScriptRoot
$workspace = Join-Path $root '.local/audio-rock'
$runtime = Join-Path $workspace 'runtime'
$notices = Join-Path $workspace 'downloads'
$stage = Join-Path $workspace 'npm'
$licenses = Join-Path $runtime 'licenses'
$null = New-Item -ItemType Directory -Force -Path $runtime, $notices, $stage, $licenses, (Join-Path $runtime 'weights/scnet')

function Get-CheckedFile([string] $Url, [string] $Destination, [string] $Hash) {
    if ((Test-Path -LiteralPath $Destination -PathType Leaf) -and
        (Get-FileHash -LiteralPath $Destination -Algorithm SHA256).Hash -eq $Hash) { return }
    $pending = "$Destination.$PID.part"
    try {
        curl.exe --fail --location --silent --show-error --retry 2 --connect-timeout 20 --max-time 300 --output $pending $Url
        if ($LASTEXITCODE -ne 0 -or (Get-FileHash -LiteralPath $pending -Algorithm SHA256).Hash -ne $Hash) {
            throw "Ophalen of controleren van $Url is mislukt."
        }
        Move-Item -LiteralPath $pending -Destination $Destination -Force
    } finally {
        if (Test-Path -LiteralPath $pending -PathType Leaf) { Remove-Item -LiteralPath $pending -Force }
    }
}

$modelRevision = 'e71bcdb42bce1d62b7fae25ba90fcbcf90f73f46'
$modelRepository = 'https://huggingface.co/audiojs/scnet'
$model = 'weights/scnet/scnet.int8.onnx'
$modelUrl = "$modelRepository/resolve/$modelRevision/scnet.int8.onnx"
$modelHash = '98228931494151762a1c4ab1ec7899a894b1f81fd4a509921a9d2f9bacc50845'
$onnxVersion = '1.30.0'
$nugetUrl = "https://api.nuget.org/v3-flatcontainer/microsoft.ml.onnxruntime/$onnxVersion/microsoft.ml.onnxruntime.$onnxVersion.nupkg"
$nugetPackage = Join-Path $notices "onnxruntime.$onnxVersion.nupkg"
Get-CheckedFile $modelUrl (Join-Path $runtime $model) $modelHash
Get-CheckedFile $nugetUrl $nugetPackage '30df119bd9164eaa187666d93147448fdd4a9a1a3caf83f1505daf7af2d1c5d2'

$licenseDownloads = @(
    @{ Path = 'SCNet-LICENSE.txt'; Url = "$modelRepository/resolve/$modelRevision/LICENSE"; Hash = '0bdf1b69335198118ab16cfc50d337b496b8c6d90e83beeaba4643781ab62513' },
    @{ Path = 'SCNet-modelkaart.md'; Url = "$modelRepository/raw/$modelRevision/README.md"; Hash = 'c12b8c9a4fa083cab96704b635fea707ad387ce3ce247fb1ae74a874880dde61' },
    @{ Path = 'audiojs-neural-LICENSE.txt'; Url = 'https://raw.githubusercontent.com/audiojs/neural/6df9aedb25cc10e54e9acddad673aac587c079a9/LICENSE'; Hash = '8fa9a071713f6dd69c723230836ebd9fb883d8f0f5e9cc17784198046d445d8d' },
    @{ Path = 'audiojs-resample-LICENSE.txt'; Url = 'https://raw.githubusercontent.com/audiojs/resample/af451862702cf02d8a294621429fd72a625d7cdb/LICENSE'; Hash = '8fa9a071713f6dd69c723230836ebd9fb883d8f0f5e9cc17784198046d445d8d' }
)
foreach ($license in $licenseDownloads) {
    $download = Join-Path $notices $license.Path
    Get-CheckedFile $license.Url $download $license.Hash
    Copy-Item -LiteralPath $download -Destination (Join-Path $licenses $license.Path) -Force
}
$archive = [IO.Compression.ZipFile]::OpenRead($nugetPackage)
try {
    foreach ($name in 'LICENSE', 'ThirdPartyNotices.txt', 'Privacy.md') {
        $entry = $archive.GetEntry($name)
        if (!$entry -or !$entry.Length) { throw "Officiële ONNX Runtime-vermelding ontbreekt voor $name." }
        [IO.Compression.ZipFileExtensions]::ExtractToFile($entry, (Join-Path $licenses "ONNXRuntime-$name"), $true)
    }
} finally {
    $archive.Dispose()
}

$dependencies = Join-Path $PSScriptRoot 'rock-engine'
foreach ($name in 'package.json', 'package-lock.json') {
    Copy-Item -LiteralPath (Join-Path $dependencies $name) -Destination (Join-Path $stage $name) -Force
    Copy-Item -LiteralPath (Join-Path $dependencies $name) -Destination (Join-Path $runtime $name) -Force
}
npm.cmd --prefix $stage ci --ignore-scripts --no-audit --no-fund --omit=dev
if ($LASTEXITCODE -ne 0) { throw 'De vastgelegde ONNX-afhankelijkheden konden niet worden voorbereid.' }

$allowedNative = @(
    'onnxruntime-node/bin/napi-v6/win32/x64/onnxruntime_binding.node',
    'onnxruntime-node/bin/napi-v6/win32/x64/onnxruntime.dll'
)
$modules = Join-Path $stage 'node_modules'
$relativeFiles = @(foreach ($file in (Get-ChildItem -LiteralPath $modules -Recurse -File -Force)) {
    $relative = [IO.Path]::GetRelativePath($modules, $file.FullName).Replace('\', '/')
    if ($relative -eq '.package-lock.json' -or $relative -like '.bin/*' -or
        ($relative -like 'onnxruntime-node/bin/*' -and $relative -notin $allowedNative)) { continue }
    $destination = Join-Path $runtime "node_modules/$relative"
    $null = New-Item -ItemType Directory -Force -Path (Split-Path -Parent $destination)
    Copy-Item -LiteralPath $file.FullName -Destination $destination -Force
    "node_modules/$relative"
})
foreach ($path in $allowedNative) {
    if ("node_modules/$path" -notin $relativeFiles) { throw "Windows x64-onderdeel ontbreekt voor $path." }
}

@"
Guitarist Companion gebruikt voor de lokale rockscheiding:

- SCNet, Tong et al., MIT, Copyright (c) 2024 starrytong.
  Checkpoint door Music-Source-Separation-Training, ONNX-conversie door audiojs.
  Bron https://github.com/starrytong/SCNet/tree/5d95bf96b19c3eede63248d171efeca8e3abb948
  Toestemming voor de gewichten en ONNX-conversie https://github.com/starrytong/SCNet/issues/35#issuecomment-4999873539
  Model $modelUrl
  De modelkaart vermeldt de voorwaarden rond MUSDB18-HQ. Er is geen trainingsaudio in deze bundel.
- @audio/neural-separate, @audio/neural-runtime en @audio/resample-sinc, MIT.
  Bron https://github.com/audiojs/neural en https://github.com/audiojs/resample
  De vertaalde modeladapters en verdere npm-afhankelijkheden behouden hun oorspronkelijke licentie en vermelding in node_modules.
- ONNX Runtime $onnxVersion, Microsoft, MIT. De licentievermeldingen zijn afkomstig uit Microsoft.ML.OnnxRuntime $onnxVersion.
  Bron https://github.com/microsoft/onnxruntime
  Licentiebundel $nugetUrl
"@ | Set-Content -LiteralPath (Join-Path $licenses 'Bronnen.txt') -Encoding utf8

$relativeFiles += @($model, 'package.json', 'package-lock.json')
$relativeFiles += @(Get-ChildItem -LiteralPath $licenses -File | ForEach-Object { "licenses/$($_.Name)" })
$files = @(foreach ($relative in ($relativeFiles | Sort-Object -Unique)) {
    $file = Get-Item -LiteralPath (Join-Path $runtime $relative)
    [ordered]@{ path = $relative; bytes = $file.Length; sha256 = (Get-FileHash -LiteralPath $file.FullName -Algorithm SHA256).Hash.ToLowerInvariant() }
})
$manifestFile = Join-Path $runtime 'manifest.json'
$pending = "$manifestFile.$PID.part"
[ordered]@{
    schemaVersion = 1; platform = 'win32-x64'; engine = 'SCNet'; version = '0.7.1'; onnxVersion = $onnxVersion
    model = $model; modelSource = $modelUrl; modelSha256 = $modelHash; modelRevision = $modelRevision
    licenseComplete = $true; files = $files
} | ConvertTo-Json -Depth 5 | Set-Content -LiteralPath $pending -Encoding utf8
Move-Item -LiteralPath $pending -Destination $manifestFile -Force
Write-Output "$($files.Count) bestanden gecontroleerd in $runtime."
