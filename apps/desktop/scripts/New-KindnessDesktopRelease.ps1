[CmdletBinding()]
param(
    [string]$CertificateThumbprint,
    [string]$TimestampUrl,
    [string]$FeedUrl,
    [string]$InstallerUrl,
    [string]$FlutterPath = 'flutter',
    [switch]$AllowUnsigned,
    [switch]$SkipBuild
)
$ErrorActionPreference = 'Stop'
$Desktop = (Resolve-Path (Join-Path $PSScriptRoot '..')).Path
$Packaging = Join-Path $Desktop 'packaging'
$Pubspec = Get-Content -LiteralPath (Join-Path $Desktop 'pubspec.yaml') -Raw
if ($Pubspec -notmatch '(?m)^version:\s*(\d+\.\d+\.\d+)\+(\d+)\s*$') {
    throw 'pubspec.yaml must contain a version such as 1.0.0+1.'
}
$Version = $Matches[1]
$Build = [int]$Matches[2]
if (-not $CertificateThumbprint -and -not $AllowUnsigned) {
    throw 'Provide a code-signing certificate thumbprint or explicitly use -AllowUnsigned for local testing.'
}
if ($SkipBuild -and $FeedUrl) { throw 'A feed-enabled release must be rebuilt with its feed URL.' }
if ($FeedUrl) {
    $FeedUri = [uri]$FeedUrl
    if ($FeedUri.Scheme -ne 'https' -or $FeedUri.UserInfo) { throw 'FeedUrl must be an HTTPS URL without credentials.' }
}
if ($InstallerUrl) {
    $InstallerUri = [uri]$InstallerUrl
    if (-not $FeedUrl -or $InstallerUri.Scheme -ne 'https' -or $InstallerUri.UserInfo -or
        $InstallerUri.Authority -ne $FeedUri.Authority -or -not $InstallerUri.AbsolutePath.EndsWith('.exe')) {
        throw 'InstallerUrl must be an HTTPS .exe on the release feed host.'
    }
}
if ($TimestampUrl -and ([uri]$TimestampUrl).Scheme -notin @('http','https')) { throw 'Invalid timestamp URL.' }

function Find-KindnessSdkTool([string]$Name) {
    $Command = Get-Command $Name -ErrorAction SilentlyContinue
    if ($Command) { return $Command.Source }
    $Root = Join-Path ${env:ProgramFiles(x86)} 'Windows Kits\10\bin'
    $Candidates = Get-ChildItem -LiteralPath $Root -Directory -ErrorAction SilentlyContinue |
        Where-Object { $_.Name -match '^\d+\.\d+\.\d+\.\d+$' } |
        Sort-Object { [version]$_.Name } -Descending
    foreach ($Candidate in $Candidates) {
        $Path = Join-Path $Candidate.FullName ('x64\' + $Name)
        if (Test-Path -LiteralPath $Path) { return $Path }
    }
    throw "$Name was not found. Install the Windows SDK or add the tool to PATH."
}
function Invoke-KindnessSigning([string]$Path) {
    $SignArgs = @('sign','/fd','SHA256','/sha1',$CertificateThumbprint)
    if ($TimestampUrl) { $SignArgs += @('/tr',$TimestampUrl,'/td','SHA256') }
    $SignArgs += $Path
    & $SignTool @SignArgs
    if ($LASTEXITCODE -ne 0) { throw 'Signing failed.' }
    & $SignTool verify /pa /all $Path
    if ($LASTEXITCODE -ne 0) { throw 'Signature verification failed.' }
}
function Find-KindnessInno {
    $Command = Get-Command ISCC.exe -ErrorAction SilentlyContinue
    if ($Command) { return $Command.Source }
    foreach ($Path in @((Join-Path ${env:ProgramFiles(x86)} 'Inno Setup 6\ISCC.exe'),
                         (Join-Path $env:ProgramFiles 'Inno Setup 6\ISCC.exe'))) {
        if (Test-Path -LiteralPath $Path) { return $Path }
    }
    return $null
}
function New-KindnessLogo([string]$Source, [string]$Destination, [int]$Size) {
    Add-Type -AssemblyName System.Drawing
    $Image = [System.Drawing.Image]::FromFile($Source)
    $Bitmap = [System.Drawing.Bitmap]::new($Size, $Size)
    $Graphics = [System.Drawing.Graphics]::FromImage($Bitmap)
    try {
        $Graphics.Clear([System.Drawing.Color]::FromArgb(53,36,184))
        $Graphics.InterpolationMode = [System.Drawing.Drawing2D.InterpolationMode]::HighQualityBicubic
        $Graphics.DrawImage($Image, 0, 0, $Size, $Size)
        $Bitmap.Save($Destination, [System.Drawing.Imaging.ImageFormat]::Png)
    } finally { $Graphics.Dispose(); $Bitmap.Dispose(); $Image.Dispose() }
}

$SignTool = $null
$Certificate = $null
if ($CertificateThumbprint) {
    $CertificateThumbprint = $CertificateThumbprint.Replace(' ','').ToUpperInvariant()
    if ($CertificateThumbprint -notmatch '^[0-9A-F]{40}$') { throw 'Invalid certificate thumbprint.' }
    $Certificate = Get-Item -LiteralPath ('Cert:\CurrentUser\My\' + $CertificateThumbprint)
    if (-not $Certificate.HasPrivateKey) { throw 'The certificate has no accessible private key.' }
    $SignTool = Find-KindnessSdkTool 'signtool.exe'
}
Push-Location $Desktop
try {
    if (-not $SkipBuild) {
        $BuildArgs = @('build','windows','--release','--no-pub',
            "--dart-define=KINDNESS_APP_VERSION=$Version","--dart-define=KINDNESS_APP_BUILD=$Build")
        if ($FeedUrl) { $BuildArgs += "--dart-define=KINDNESS_RELEASE_FEED_URL=$FeedUrl" }
        & $FlutterPath @BuildArgs
        if ($LASTEXITCODE -ne 0) { throw 'Flutter release build failed.' }
    }
    $Release = Join-Path $Desktop 'build\windows\x64\runner\Release'
    if (-not (Test-Path -LiteralPath (Join-Path $Release 'kindness_one.exe')) -or
        -not (Test-Path -LiteralPath (Join-Path $Release 'data\flutter_assets'))) {
        throw 'A complete Windows release build is required.'
    }
    $Output = Join-Path $Desktop ('build\desktop-release\' + $Version + '-' + $Build + '-' + (Get-Date -Format 'yyyyMMdd-HHmmss'))
    $AppDir = Join-Path $Output 'app'
    New-Item -ItemType Directory -Path $AppDir -Force | Out-Null
    Get-ChildItem -LiteralPath $Release -Force | Copy-Item -Destination $AppDir -Recurse
    if ($Certificate) { Invoke-KindnessSigning (Join-Path $AppDir 'kindness_one.exe') }
    $Portable = Join-Path $Output ('Kindness-One-' + $Version + '-Portable.zip')
    Compress-Archive -LiteralPath $AppDir -DestinationPath $Portable
    $Inno = Find-KindnessInno
    if ($Inno) {
        & $Inno "/DAppDir=$AppDir" "/DAppVersion=$Version" "/DOutputDir=$Output" (Join-Path $Packaging 'KindnessOne.iss')
        if ($LASTEXITCODE -ne 0) { throw 'Inno Setup compilation failed.' }
        $Installer = Join-Path $Output ('Kindness-One-' + $Version + '-Setup.exe')
        if ($Certificate) { Invoke-KindnessSigning $Installer }
        if ($InstallerUrl) {
            if (-not $Certificate) { throw 'Release metadata requires a signed installer.' }
            $Manifest = @{ version = $Version; build = $Build; url = $InstallerUrl
                sha256 = (Get-FileHash -LiteralPath $Installer -Algorithm SHA256).Hash.ToLowerInvariant() }
            $Json = $Manifest | ConvertTo-Json
            [System.IO.File]::WriteAllText((Join-Path $Output 'desktop-release.json'), $Json, [System.Text.UTF8Encoding]::new($false))
        }
    } else {
        if ($InstallerUrl) { throw 'Inno Setup is required to produce the .exe update installer.' }
        $MakeAppx = Find-KindnessSdkTool 'makeappx.exe'
        $MsixDir = Join-Path $Output 'msix-package'
        New-Item -ItemType Directory -Path $MsixDir | Out-Null
        Get-ChildItem -LiteralPath $AppDir -Force | Copy-Item -Destination $MsixDir -Recurse
        $Assets = Join-Path $MsixDir 'Assets'
        New-Item -ItemType Directory -Path $Assets -Force | Out-Null
        $Logo = Join-Path $Desktop 'assets\brand\kindness-one-logo.png'
        New-KindnessLogo $Logo (Join-Path $Assets 'StoreLogo.png') 50
        New-KindnessLogo $Logo (Join-Path $Assets 'Square44.png') 44
        New-KindnessLogo $Logo (Join-Path $Assets 'Square150.png') 150
        $Publisher = if ($Certificate) { $Certificate.Subject } else { 'CN=Kindness One' }
        $Publisher = [System.Security.SecurityElement]::Escape($Publisher)
        $Parts = $Version.Split('.')
        if ($Build -gt 65535 -or ($Parts | Where-Object { [int]$_ -gt 65535 })) { throw 'MSIX version component exceeds 65535.' }
        $ManifestText = Get-Content -LiteralPath (Join-Path $Packaging 'AppxManifest.template.xml') -Raw
        $ManifestText = $ManifestText.Replace('__PUBLISHER__', $Publisher).Replace('__VERSION__', ($Version + '.' + $Build))
        $ManifestText | Set-Content -LiteralPath (Join-Path $MsixDir 'AppxManifest.xml') -Encoding UTF8
        $Msix = Join-Path $Output ('Kindness-One-' + $Version + '.msix')
        & $MakeAppx pack /d $MsixDir /p $Msix /o
        if ($LASTEXITCODE -ne 0) { throw 'MSIX packaging failed.' }
        if ($Certificate) { Invoke-KindnessSigning $Msix }
        Write-Host 'Inno Setup was not found. Created an MSIX package.'
    }
    Write-Host "Release output: $Output"
    if (-not $Certificate) { Write-Warning 'Unsigned local artifacts must not be distributed as signed releases.' }
} finally { Pop-Location }
