# BLACKCELL Native Preview — run locally on Windows, not Hostinger.
# Downloads no executable, does not modify Firefox installations or security settings.
$ErrorActionPreference = 'Stop'
$dest = Join-Path $env:LOCALAPPDATA 'BLACKCELL\EclipseNativePreview'
$addon = Join-Path $dest 'prototype'
$profile = Join-Path $dest 'profile'
New-Item -ItemType Directory -Force -Path $addon,$profile | Out-Null
$revision = 'e7e71d11e7bf33a99d2093496310a4582761ec9c'
$source = "https://raw.githubusercontent.com/pjs7zyw62m-del/Management-System/$revision/integrations/blackcell-browser-native/prototype"
$files = @('manifest.json','workspace.js','start.html','start.js','sidebar.html','sidebar.css','sidebar.js')
foreach ($name in $files) {
  Invoke-WebRequest -UseBasicParsing -Uri "$source/$name" -OutFile (Join-Path $addon $name)
}
$manifest = Get-Content (Join-Path $addon 'manifest.json') -Raw | ConvertFrom-Json
if ($manifest.version -ne '0.2.0') { throw 'Unexpected preview version.' }
$candidates = @(
  (Join-Path $env:ProgramFiles 'Mozilla Firefox\firefox.exe'),
  (Join-Path $env:LOCALAPPDATA 'Mozilla Firefox\firefox.exe')
)
if (${env:ProgramFiles(x86)}) { $candidates += (Join-Path ${env:ProgramFiles(x86)} 'Mozilla Firefox\firefox.exe') }
$firefox = $candidates | Where-Object { Test-Path $_ -PathType Leaf } | Select-Object -First 1
if (-not $firefox) { throw 'Install the current Firefox release from https://www.mozilla.org/firefox/new/ and rerun this script.' }
Write-Host 'Opening a separate Firefox test profile. Your normal profile is untouched.'
Write-Host 'Select Load Temporary Add-on, then paste this path in the file picker:'
Write-Host (Join-Path $addon 'manifest.json')
Start-Process -FilePath $firefox -ArgumentList @('-no-remote','-profile',('"' + $profile + '"'),'about:debugging#/runtime/this-firefox')
