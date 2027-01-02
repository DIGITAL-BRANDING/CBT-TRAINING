[CmdletBinding()]
param(
    [Parameter(Mandatory = $true)][string]$NsisPath,
    [string]$RedistDirectory,
    [string]$CertificateThumbprint,
    [string]$SignToolPath,
    [string]$TimestampUrl,
    [string]$FlutterPath = 'flutter',
    [switch]$SkipBuild
)
$ErrorActionPreference = 'Stop'
$Desktop = (Resolve-Path (Join-Path $PSScriptRoot '..')).Path
$Compiler = (Resolve-Path -LiteralPath $NsisPath).Path
$Pubspec = Get-Content -LiteralPath (Join-Path $Desktop 'pubspec.yaml') -Raw
if ($Pubspec -notmatch '(?m)^version:\s*(\d+\.\d+\.\d+)\+(\d+)\s*$') {
    throw 'A version and build number are required in pubspec.yaml.'
}
$Version = $Matches[1]
$Build = [int]$Matches[2]
if (-not $RedistDirectory) {
    $VsWhere = Join-Path ${env:ProgramFiles(x86)} 'Microsoft Visual Studio\Installer\vswhere.exe'
    if (-not (Test-Path -LiteralPath $VsWhere)) { throw 'Provide the x64 Visual C++ CRT redist directory.' }
    $Vs = & $VsWhere -latest -property installationPath
    $RedistRoot = Join-Path $Vs 'VC\Redist\MSVC'
    $Candidate = Get-ChildItem -LiteralPath $RedistRoot -Directory |
        Where-Object { $_.Name -match '^\d+\.\d+\.\d+$' } |
        Sort-Object { [version]$_.Name } -Descending | Select-Object -First 1
    if (-not $Candidate) { throw 'Visual C++ redist files were not found.' }
    $Crt = Get-ChildItem -LiteralPath (Join-Path $Candidate.FullName 'x64') -Directory |
        Where-Object { $_.Name -match '^Microsoft\.VC\d+\.CRT$' } | Select-Object -First 1
    if (-not $Crt) { throw 'The x64 Visual C++ CRT directory was not found.' }
    $RedistDirectory = $Crt.FullName
}
if (-not (Test-Path -LiteralPath (Join-Path $RedistDirectory 'vcruntime140.dll'))) {
    throw 'Provide the licensed x64 Visual C++ CRT redistributable directory.'
}
if ($CertificateThumbprint) {
    $CertificateThumbprint = $CertificateThumbprint.Replace(' ','').ToUpperInvariant()
    if ($CertificateThumbprint -notmatch '^[0-9A-F]{40}$') { throw 'Invalid certificate thumbprint.' }
    if (-not $SignToolPath) { $SignToolPath = (Get-Command signtool.exe).Source }
    $Cert = Get-Item -LiteralPath ('Cert:\CurrentUser\My\' + $CertificateThumbprint)
    if (-not $Cert.HasPrivateKey) { throw 'Certificate has no accessible private key.' }
}
function Invoke-KindnessSetupSignature([string]$File) {
    $Arguments = @('sign','/fd','SHA256','/sha1',$CertificateThumbprint)
    if ($TimestampUrl) { $Arguments += @('/tr',$TimestampUrl,'/td','SHA256') }
    & $SignToolPath @Arguments $File
    if ($LASTEXITCODE -ne 0) { throw 'Signing failed.' }
    & $SignToolPath verify /pa /all $File
    if ($LASTEXITCODE -ne 0) { throw 'Signature verification failed.' }
}
Push-Location $Desktop
try {
    if (-not $SkipBuild) {
        & $FlutterPath build windows --release --no-pub "--dart-define=KINDNESS_APP_VERSION=$Version" "--dart-define=KINDNESS_APP_BUILD=$Build"
        if ($LASTEXITCODE -ne 0) { throw 'Flutter build failed.' }
    }
    $Release = Join-Path $Desktop 'build\windows\x64\runner\Release'
    if (-not (Test-Path -LiteralPath (Join-Path $Release 'kindness_one.exe')) -or
        -not (Test-Path -LiteralPath (Join-Path $Release 'data\flutter_assets'))) {
        throw 'A complete Windows release is required.'
    }
    $Stage = Join-Path $Desktop ('build\setup-stage\' + [guid]::NewGuid().ToString('N'))
    $App = Join-Path $Stage 'app'
    New-Item -ItemType Directory -Path $App -Force | Out-Null
    Get-ChildItem -LiteralPath $Release -Force | Copy-Item -Destination $App -Recurse
    Get-ChildItem -LiteralPath $RedistDirectory -Filter '*.dll' -File | Copy-Item -Destination $App
    if ($CertificateThumbprint) { Invoke-KindnessSetupSignature (Join-Path $App 'kindness_one.exe') }
    $RemoveFile = Join-Path $Stage 'remove.nsh'
    $CheckFile = Join-Path $Stage 'check.nsh'
    $Lines = [System.Collections.Generic.List[string]]::new()
    $Checks = [System.Collections.Generic.List[string]]::new()
    foreach ($File in (Get-ChildItem -LiteralPath $App -File -Recurse)) {
        $Relative = $File.FullName.Substring($App.Length + 1).Replace('$','$$')
        $Lines.Add('Delete "$INSTDIR\' + $Relative + '"')
        $Checks.Add('Push "$INSTDIR\' + $Relative + '"')
        $Checks.Add('Call CheckDestinationFile')
    }
    foreach ($Directory in (Get-ChildItem -LiteralPath $App -Directory -Recurse | Sort-Object { $_.FullName.Length } -Descending)) {
        $Relative = $Directory.FullName.Substring($App.Length + 1).Replace('$','$$')
        $Lines.Add('RMDir "$INSTDIR\' + $Relative + '"')
    }
    [System.IO.File]::WriteAllLines($RemoveFile, $Lines, [System.Text.UTF8Encoding]::new($false))
    [System.IO.File]::WriteAllLines($CheckFile, $Checks, [System.Text.UTF8Encoding]::new($false))
    $Output = Join-Path $Desktop 'build\desktop-installer'
    New-Item -ItemType Directory -Path $Output -Force | Out-Null
    $Setup = Join-Path $Output ("Kindness-One-$Version-Setup.exe")
    $Defines = @("/DAPPDIR=$App", "/DREMOVEFILE=$RemoveFile", "/DCHECKFILE=$CheckFile", "/DSETUPFILE=$Setup",
        "/DAPPVERSION=$Version", "/DFILEVERSION=$Version.$Build")
    & $Compiler @Defines (Join-Path $Desktop 'packaging\KindnessOne.nsi')
    if ($LASTEXITCODE -ne 0) { throw 'NSIS compilation failed.' }
    if ($CertificateThumbprint) { Invoke-KindnessSetupSignature $Setup }
    $Hash = (Get-FileHash -LiteralPath $Setup -Algorithm SHA256).Hash.ToLowerInvariant()
    Write-Host "Installer: $Setup"
    Write-Host "SHA256: $Hash"
    if (-not $CertificateThumbprint) { Write-Warning 'This installer is unsigned. Sign it before public distribution.' }
} finally { Pop-Location }
