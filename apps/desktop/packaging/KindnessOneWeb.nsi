Unicode true
!include "MUI2.nsh"

Name "Kindness One Web"
OutFile "${SETUPFILE}"
InstallDir "$LOCALAPPDATA\Programs\Kindness One Web"
RequestExecutionLevel user
SetCompressor /SOLID lzma
ShowInstDetails show
VIProductVersion "1.0.0.0"
VIAddVersionKey "ProductName" "Kindness One Web"
VIAddVersionKey "FileDescription" "Kindness One Web Launcher"
VIAddVersionKey "FileVersion" "1.0.0"
VIAddVersionKey "ProductVersion" "1.0.0"
VIAddVersionKey "LegalCopyright" "Kindness One"

!define MUI_ABORTWARNING
!define MUI_WELCOMEPAGE_TITLE "Install Kindness One Web"
!define MUI_WELCOMEPAGE_TEXT "This installer adds Start menu and desktop shortcuts to Kindness One Web. It opens the hosted service in your default browser. A supported browser and internet connection are needed for sign-in and online services."
!insertmacro MUI_PAGE_WELCOME
!insertmacro MUI_PAGE_INSTFILES
!define MUI_FINISHPAGE_RUN "$INSTDIR\Kindness One Web.url"
!define MUI_FINISHPAGE_RUN_TEXT "Open Kindness One Web"
!insertmacro MUI_PAGE_FINISH
!insertmacro MUI_UNPAGE_CONFIRM
!insertmacro MUI_UNPAGE_INSTFILES
!insertmacro MUI_LANGUAGE "English"

Section "Install"
  SetShellVarContext current
  SetOutPath "$INSTDIR"
  WriteINIStr "$INSTDIR\Kindness One Web.url" "InternetShortcut" "URL" "https://cbt.k-tech.com.ng/"
  CreateDirectory "$SMPROGRAMS\Kindness One"
  CreateShortCut "$SMPROGRAMS\Kindness One\Kindness One Web.lnk" "$INSTDIR\Kindness One Web.url"
  CreateShortCut "$DESKTOP\Kindness One Web.lnk" "$INSTDIR\Kindness One Web.url"
  WriteUninstaller "$INSTDIR\Uninstall.exe"
  WriteRegStr HKCU "Software\Microsoft\Windows\CurrentVersion\Uninstall\KindnessOneWeb" "DisplayName" "Kindness One Web"
  WriteRegStr HKCU "Software\Microsoft\Windows\CurrentVersion\Uninstall\KindnessOneWeb" "DisplayVersion" "1.0.0"
  WriteRegStr HKCU "Software\Microsoft\Windows\CurrentVersion\Uninstall\KindnessOneWeb" "InstallLocation" "$INSTDIR"
  WriteRegStr HKCU "Software\Microsoft\Windows\CurrentVersion\Uninstall\KindnessOneWeb" "UninstallString" '"$INSTDIR\Uninstall.exe"'
SectionEnd

Section "Uninstall"
  SetShellVarContext current
  Delete "$SMPROGRAMS\Kindness One\Kindness One Web.lnk"
  RMDir "$SMPROGRAMS\Kindness One"
  Delete "$DESKTOP\Kindness One Web.lnk"
  Delete "$INSTDIR\Kindness One Web.url"
  Delete "$INSTDIR\Uninstall.exe"
  DeleteRegKey HKCU "Software\Microsoft\Windows\CurrentVersion\Uninstall\KindnessOneWeb"
  RMDir "$INSTDIR"
SectionEnd
