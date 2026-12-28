Unicode true
!include "MUI2.nsh"
!include "x64.nsh"
!include "WinVer.nsh"

Name "Kindness One"
OutFile "${SETUPFILE}"
InstallDir "$LOCALAPPDATA\Programs\Kindness One"
RequestExecutionLevel user
SetCompressor /SOLID lzma
ShowInstDetails show
ShowUnInstDetails show
VIProductVersion "${FILEVERSION}"
VIAddVersionKey "ProductName" "Kindness One"
VIAddVersionKey "FileDescription" "Kindness One Setup"
VIAddVersionKey "FileVersion" "${APPVERSION}"
VIAddVersionKey "ProductVersion" "${APPVERSION}"
VIAddVersionKey "LegalCopyright" "Kindness One"

!define MUI_ABORTWARNING
!insertmacro MUI_PAGE_WELCOME
!insertmacro MUI_PAGE_INSTFILES
!define MUI_FINISHPAGE_RUN "$INSTDIR\kindness_one.exe"
!insertmacro MUI_PAGE_FINISH
!insertmacro MUI_UNPAGE_CONFIRM
!insertmacro MUI_UNPAGE_INSTFILES
!insertmacro MUI_LANGUAGE "English"

Function .onInit
  ${IfNot} ${RunningX64}
    MessageBox MB_OK|MB_ICONSTOP "Kindness One requires 64-bit Windows."
    Abort
  ${EndIf}
  ${IfNot} ${AtLeastWin10}
    MessageBox MB_OK|MB_ICONSTOP "Kindness One requires Windows 10 or later."
    Abort
  ${EndIf}
  SetRegView 64
  SetShellVarContext current
FunctionEnd

Section "Install"
  SetRegView 64
  SetShellVarContext current
  SetOutPath "$INSTDIR"
  SetOverwrite on
  File /r "${APPDIR}\*"
  WriteUninstaller "$INSTDIR\Uninstall.exe"
  CreateDirectory "$SMPROGRAMS\Kindness One"
  CreateShortCut "$SMPROGRAMS\Kindness One\Kindness One.lnk" "$INSTDIR\kindness_one.exe"
  CreateShortCut "$DESKTOP\Kindness One.lnk" "$INSTDIR\kindness_one.exe"
  WriteRegStr HKCU "Software\Microsoft\Windows\CurrentVersion\Uninstall\KindnessOne" "DisplayName" "Kindness One"
  WriteRegStr HKCU "Software\Microsoft\Windows\CurrentVersion\Uninstall\KindnessOne" "DisplayVersion" "${APPVERSION}"
  WriteRegStr HKCU "Software\Microsoft\Windows\CurrentVersion\Uninstall\KindnessOne" "Publisher" "Kindness One"
  WriteRegStr HKCU "Software\Microsoft\Windows\CurrentVersion\Uninstall\KindnessOne" "InstallLocation" "$INSTDIR"
  WriteRegStr HKCU "Software\Microsoft\Windows\CurrentVersion\Uninstall\KindnessOne" "DisplayIcon" "$INSTDIR\kindness_one.exe"
  WriteRegStr HKCU "Software\Microsoft\Windows\CurrentVersion\Uninstall\KindnessOne" "UninstallString" '"$INSTDIR\Uninstall.exe"'
  WriteRegDWORD HKCU "Software\Microsoft\Windows\CurrentVersion\Uninstall\KindnessOne" "NoModify" 1
  WriteRegDWORD HKCU "Software\Microsoft\Windows\CurrentVersion\Uninstall\KindnessOne" "NoRepair" 1
SectionEnd

Section "Uninstall"
  SetRegView 64
  SetShellVarContext current
  !include "${REMOVEFILE}"
  Delete "$INSTDIR\Uninstall.exe"
  Delete "$SMPROGRAMS\Kindness One\Kindness One.lnk"
  RMDir "$SMPROGRAMS\Kindness One"
  Delete "$DESKTOP\Kindness One.lnk"
  DeleteRegKey HKCU "Software\Microsoft\Windows\CurrentVersion\Uninstall\KindnessOne"
  RMDir "$INSTDIR"
SectionEnd
