$ErrorActionPreference = 'Stop'
$omrVersion = '5.11.0'
$root = [IO.Path]::GetFullPath((Join-Path $PSScriptRoot '..'))
$cache = Join-Path $root '.local'
$destination = Join-Path $cache 'audiveris'
$asset = "Audiveris-$omrVersion-windowsConsole-x86_64.msi"
$installer = Join-Path $cache $asset
$hash = '5F1B4E96A12C53C7DA426814B76E599363C4181E291855996E0A6878DDA95F71'
New-Item -ItemType Directory -Force -Path $cache,$destination | Out-Null
if (!(Test-Path -LiteralPath $installer -PathType Leaf)) {
    Invoke-WebRequest -Uri "https://github.com/Audiveris/audiveris/releases/download/$omrVersion/$asset" -OutFile $installer
}
if ((Get-FileHash -LiteralPath $installer -Algorithm SHA256).Hash -ne $hash) { throw 'De Audiveris-download heeft een onjuiste SHA-256.' }
$omrHome = Join-Path $destination 'Audiveris'
if (!(Test-Path -LiteralPath (Join-Path $omrHome 'Audiveris.exe') -PathType Leaf)) {
    $arguments = '/a "{0}" /quiet /norestart TARGETDIR="{1}" /l*v "{2}"' -f $installer,$destination,(Join-Path $cache 'omr-extraction.log')
    $extractor = Start-Process -FilePath 'msiexec.exe' -ArgumentList $arguments -WindowStyle Hidden -Wait -PassThru
    if ($extractor.ExitCode -ne 0) { throw "Audiveris-uitpakken is mislukt met code $($extractor.ExitCode)." }
}
$models = Join-Path $omrHome 'tessdata'
New-Item -ItemType Directory -Force -Path $models | Out-Null
$english = Join-Path $models 'eng.traineddata'
if (!(Test-Path -LiteralPath $english -PathType Leaf)) {
    Invoke-WebRequest -Uri 'https://raw.githubusercontent.com/tesseract-ocr/tessdata/4.1.0/eng.traineddata' -OutFile $english
}
if ((Get-FileHash -LiteralPath $english -Algorithm SHA256).Hash -ne 'DAA0C97D651C19FBA3B25E81317CD697E9908C8208090C94C3905381C23FC047') { throw 'Het Engelse OCR-model heeft een onjuiste SHA-256.' }
foreach ($license in @(
    @{ file = 'Audiveris-LICENSE.txt'; url = 'https://raw.githubusercontent.com/Audiveris/audiveris/5.11.0/LICENSE' },
    @{ file = 'Tesseract-LICENSE.txt'; url = 'https://raw.githubusercontent.com/tesseract-ocr/tessdata/4.1.0/LICENSE' }
)) {
    $file = Join-Path $cache $license.file
    if (!(Test-Path -LiteralPath $file -PathType Leaf)) { Invoke-WebRequest -Uri $license.url -OutFile $file }
}
Write-Output $omrHome
