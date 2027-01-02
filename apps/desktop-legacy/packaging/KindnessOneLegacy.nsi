Unicode true
!include "MUI2.nsh"
!include "WinVer.nsh"
!include "LogicLib.nsh"

!ifndef APPFILE
  !error "APPFILE must point to the compiled x86 application."
!endif
!ifndef SETUPFILE
  !error "SETUPFILE must point to the installer output."
!endif
!ifndef APPVERSION
  !define APPVERSION "0.1.0"
!endif

Name "Kindness One Legacy Desktop"
OutFile "${SETUPFILE}"
InstallDir "$LOCALAPPDATA\Programs\Kindness One Legacy"
RequestExecutionLevel user
SetCompressor /SOLID lzma
ShowInstDetails show
ShowUnInstDetails show
VIProductVersion "0.1.0.0"
VIAddVersionKey "ProductName" "Kindness One Legacy Desktop"
VIAddVersionKey "FileDescription" "Kindness One 32-bit Windows Setup"
VIAddVersionKey "FileVersion" "${APPVERSION}"
VIAddVersionKey "ProductVersion" "${APPVERSION}"
VIAddVersionKey "LegalCopyright" "Kindness One"

!define MUI_ABORTWARNING
!insertmacro MUI_PAGE_WELCOME
!insertmacro MUI_PAGE_INSTFILES
!define MUI_FINISHPAGE_RUN "$INSTDIR\KindnessOne.Legacy.exe"
!insertmacro MUI_PAGE_FINISH
!insertmacro MUI_UNPAGE_CONFIRM
!insertmacro MUI_UNPAGE_INSTFILES
!insertmacro MUI_LANGUAGE "English"

Function .onInit
  System::Call 'kernel32::CreateMutexW(p 0, i 0, w "Local\KindnessOneLegacySetup") p .r0 ?e'
  Pop $1
  ${If} $1 == 183
    MessageBox MB_OK|MB_ICONEXCLAMATION "Kindness One Legacy Setup is already running." /SD IDOK
    Abort
  ${EndIf}
  ${IfNot} ${AtLeastWin7}
    MessageBox MB_OK|MB_ICONSTOP "Kindness One Legacy requires Windows 7 SP1 or later." /SD IDOK
    Abort
  ${EndIf}
  SetRegView 32
  ReadRegDWORD $0 HKLM "SOFTWARE\Microsoft\NET Framework Setup\NDP\v4\Full" "Release"
  ${If} $0 < 394254
    MessageBox MB_OK|MB_ICONSTOP "Kindness One Legacy needs .NET Framework 4.6.1 or later. Install it for this computer, then run Setup again." /SD IDOK
    Abort
  ${EndIf}
  SetShellVarContext current
FunctionEnd

Section "Install"
  SetShellVarContext current
  SetOutPath "$INSTDIR"
  ClearErrors
  File "${APPFILE}"
  File "${APPFILE}.config"
  ${If} ${Errors}
    MessageBox MB_OK|MB_ICONSTOP "Setup could not copy the application. Close Kindness One Legacy and run Setup again." /SD IDOK
    Abort
  ${EndIf}
  WriteUninstaller "$INSTDIR\Uninstall.exe"
  CreateDirectory "$SMPROGRAMS\Kindness One Legacy"
  CreateShortCut "$SMPROGRAMS\Kindness One Legacy\Kindness One Legacy.lnk" "$INSTDIR\KindnessOne.Legacy.exe"
  CreateShortCut "$DESKTOP\Kindness One Legacy.lnk" "$INSTDIR\KindnessOne.Legacy.exe"
  WriteRegStr HKCU "Software\Microsoft\Windows\CurrentVersion\Uninstall\KindnessOneLegacy" "DisplayName" "Kindness One Legacy Desktop"
  WriteRegStr HKCU "Software\Microsoft\Windows\CurrentVersion\Uninstall\KindnessOneLegacy" "DisplayVersion" "${APPVERSION}"
  WriteRegStr HKCU "Software\Microsoft\Windows\CurrentVersion\Uninstall\KindnessOneLegacy" "Publisher" "Kindness One"
  WriteRegStr HKCU "Software\Microsoft\Windows\CurrentVersion\Uninstall\KindnessOneLegacy" "InstallLocation" "$INSTDIR"
  WriteRegStr HKCU "Software\Microsoft\Windows\CurrentVersion\Uninstall\KindnessOneLegacy" "DisplayIcon" "$INSTDIR\KindnessOne.Legacy.exe"
  WriteRegStr HKCU "Software\Microsoft\Windows\CurrentVersion\Uninstall\KindnessOneLegacy" "UninstallString" '"$INSTDIR\Uninstall.exe"'
  WriteRegDWORD HKCU "Software\Microsoft\Windows\CurrentVersion\Uninstall\KindnessOneLegacy" "NoModify" 1
  WriteRegDWORD HKCU "Software\Microsoft\Windows\CurrentVersion\Uninstall\KindnessOneLegacy" "NoRepair" 1
SectionEnd

Section "Uninstall"
  SetShellVarContext current
  Delete "$INSTDIR\KindnessOne.Legacy.exe"
  Delete "$INSTDIR\KindnessOne.Legacy.exe.config"
  Delete "$INSTDIR\Uninstall.exe"
  Delete "$SMPROGRAMS\Kindness One Legacy\Kindness One Legacy.lnk"
  RMDir "$SMPROGRAMS\Kindness One Legacy"
  Delete "$DESKTOP\Kindness One Legacy.lnk"
  DeleteRegKey HKCU "Software\Microsoft\Windows\CurrentVersion\Uninstall\KindnessOneLegacy"
  RMDir "$INSTDIR"
SectionEnd
