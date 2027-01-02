[CmdletBinding()]
param([Parameter(Mandatory = $true)][string]$NsisPath)

$ErrorActionPreference = 'Stop'
$Desktop = (Resolve-Path (Join-Path $PSScriptRoot '..')).Path
$Compiler = (Resolve-Path -LiteralPath $NsisPath).Path
$Root = Join-Path $Desktop ('build\preflight-test\' + [guid]::NewGuid().ToString('N'))
New-Item -ItemType Directory -Path $Root -Force | Out-Null
$Source = Get-Content -LiteralPath (Join-Path $Desktop 'packaging\KindnessOne.nsi') -Raw
$Match = [regex]::Match($Source, '(?s)Function CheckDestinationFile\r?\n.*?FunctionEnd')
if (-not $Match.Success) { throw 'Preflight function not found.' }
$Harness = @'
Unicode true
!include "LogicLib.nsh"
Name "Kindness preflight test"
OutFile "test.exe"
RequestExecutionLevel user
SilentInstall silent
Function .onInit
FunctionEnd
FUNCTION_PLACEHOLDER
Section
  Push "$EXEDIR\probe.dll"
  Call CheckDestinationFile
  FileOpen $0 "$EXEDIR\passed.txt" w
  FileClose $0
SectionEnd
'@
$Harness = $Harness.Replace('FUNCTION_PLACEHOLDER', $Match.Value)
[System.IO.File]::WriteAllText((Join-Path $Root 'test.nsi'), $Harness, [System.Text.UTF8Encoding]::new($false))
Push-Location $Root
try {
    & $Compiler 'test.nsi' | Out-Null
    if ($LASTEXITCODE -ne 0) { throw 'Test harness compilation failed.' }
    $Probe = Join-Path $Root 'probe.dll'
    $Marker = Join-Path $Root 'passed.txt'
    [System.IO.File]::WriteAllText($Probe, 'test')
    Start-Process -FilePath (Join-Path $Root 'test.exe') -ArgumentList '/S' -WindowStyle Hidden -Wait
    if (-not (Test-Path -LiteralPath $Marker)) { throw 'Writable file was rejected.' }
    [System.IO.File]::Delete($Marker)
    $Lock = [System.IO.File]::Open($Probe, 'Open', 'ReadWrite', 'None')
    try {
        Start-Process -FilePath (Join-Path $Root 'test.exe') -ArgumentList '/S' -WindowStyle Hidden -Wait
        if (Test-Path -LiteralPath $Marker) { throw 'Locked file was accepted.' }
    } finally { $Lock.Dispose() }
    Write-Host 'Preflight passed for writable and locked files.'
} finally { Pop-Location }
