[CmdletBinding()]
param(
    [Parameter(Mandatory = $true)][string]$NsisPath,
    [string]$MsBuildPath,
    [string]$FrameworkPathOverride,
    [switch]$SkipBuild
)
$ErrorActionPreference = 'Stop'
$Project = (Resolve-Path (Join-Path $PSScriptRoot '..')).Path
$Compiler = (Resolve-Path -LiteralPath $NsisPath).Path
if (-not $MsBuildPath) {
    $Candidate = Join-Path ${env:ProgramFiles} 'Microsoft Visual Studio\18\Community\MSBuild\Current\Bin\MSBuild.exe'
    if (-not (Test-Path -LiteralPath $Candidate)) {
        $Candidate = Join-Path ${env:ProgramFiles(x86)} 'Microsoft Visual Studio\2022\Community\MSBuild\Current\Bin\MSBuild.exe'
    }
    if (-not (Test-Path -LiteralPath $Candidate)) { throw 'MSBuild was not found. Pass -MsBuildPath with the Visual Studio MSBuild.exe path.' }
    $MsBuildPath = $Candidate
}
$MsBuildPath = (Resolve-Path -LiteralPath $MsBuildPath).Path
$Executable = Join-Path $Project 'bin\Release\KindnessOne.Legacy.exe'
if (-not $SkipBuild) {
    $BuildArguments = @((Join-Path $Project 'KindnessOne.Legacy.csproj'), '/p:Configuration=Release', '/p:Platform=x86', '/verbosity:minimal')
    if ($FrameworkPathOverride) { $BuildArguments += "/p:FrameworkPathOverride=$FrameworkPathOverride" }
    & $MsBuildPath @BuildArguments
    if ($LASTEXITCODE -ne 0) { throw 'The x86 WPF application build failed.' }
}
if (-not (Test-Path -LiteralPath $Executable)) { throw 'The release executable is missing. Build the x86 project first.' }
if (-not (Test-Path -LiteralPath ($Executable + '.config'))) { throw 'The release runtime configuration is missing. Build the x86 project first.' }
$OutputDirectory = Join-Path $Project 'build\installer'
New-Item -ItemType Directory -Path $OutputDirectory -Force | Out-Null
$Setup = Join-Path $OutputDirectory 'Kindness-One-Legacy-Setup-x86.exe'
& $Compiler "/DAPPFILE=$Executable" "/DSETUPFILE=$Setup" '/DAPPVERSION=0.1.0' (Join-Path $Project 'packaging\KindnessOneLegacy.nsi')
if ($LASTEXITCODE -ne 0) { throw 'NSIS compilation failed.' }
$Hash = (Get-FileHash -LiteralPath $Setup -Algorithm SHA256).Hash.ToLowerInvariant()
Write-Host "Installer: $Setup"
Write-Host "SHA256: $Hash"
Write-Warning 'This installer is unsigned. Windows may display a publisher warning until a code-signing certificate is added.'
