#ifndef AppDir
  #error "AppDir must point to the staged Flutter release directory"
#endif
#ifndef AppVersion
  #error "AppVersion is required"
#endif
#ifndef OutputDir
  #error "OutputDir is required"
#endif

[Setup]
AppId={{DEB7429B-B88F-4F1B-AB63-1F6C477D6E8F}
AppName=Kindness One
AppVersion={#AppVersion}
AppPublisher=Kindness One
DefaultDirName={autopf}\Kindness One
DefaultGroupName=Kindness One
OutputDir={#OutputDir}
OutputBaseFilename=Kindness-One-{#AppVersion}-Setup
Compression=lzma2
SolidCompression=yes
PrivilegesRequired=admin
ArchitecturesAllowed=x64compatible
ArchitecturesInstallIn64BitMode=x64compatible
UninstallDisplayIcon={app}\kindness_one.exe
CloseApplications=yes

[Tasks]
Name: "desktopicon"; Description: "Create a desktop shortcut"; GroupDescription: "Additional shortcuts:"

[Files]
Source: "{#AppDir}\*"; DestDir: "{app}"; Flags: ignoreversion recursesubdirs createallsubdirs

[Icons]
Name: "{group}\Kindness One"; Filename: "{app}\kindness_one.exe"
Name: "{autodesktop}\Kindness One"; Filename: "{app}\kindness_one.exe"; Tasks: desktopicon

[Run]
Filename: "{app}\kindness_one.exe"; Description: "Launch Kindness One"; Flags: nowait postinstall skipifsilent
