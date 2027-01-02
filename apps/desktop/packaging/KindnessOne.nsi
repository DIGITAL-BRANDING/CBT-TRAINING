Unicode true
!include "MUI2.nsh"
!include "x64.nsh"
!include "WinVer.nsh"
!include "LogicLib.nsh"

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
  ; Keep two copies of Setup from writing to the same directory at once.
  System::Call 'kernel32::CreateMutexW(p 0, i 0, w "Local\KindnessOneSetup") p .r0 ?e'
  Pop $1
  ${If} $1 == 183
    MessageBox MB_OK|MB_ICONEXCLAMATION "Kindness One Setup is already running." /SD IDOK
    Abort
  ${EndIf}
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

; Check each existing destination before extracting any application files.
; Windows may lock DLLs while Kindness One or another installer is running.
Function CheckDestinationFile
  Exch $0
  Push $1
  Push $2
  IfFileExists "$0" 0 check_done
  check_retry:
    System::Call 'kernel32::CreateFileW(w r0, i 0x40000000, i 0, p 0, i 3, i 0x80, p 0) p .r1'
    ${If} $1 == -1
      MessageBox MB_RETRYCANCEL|MB_ICONEXCLAMATION "Setup cannot write to:$\r$\n$0$\r$\n$\r$\nClose Kindness One and any other Kindness One installers, then select Retry. Cancel stops setup before application files are replaced." /SD IDCANCEL IDRETRY check_retry
      Pop $2
      Pop $1
      Pop $0
      Abort
    ${EndIf}
    System::Call 'kernel32::CloseHandle(p r1)'
  check_done:
  Pop $2
  Pop $1
  Pop $0
FunctionEnd

Section "Install"
  SetRegView 64
  SetShellVarContext current
  ClearErrors
  SetOutPath "$INSTDIR"
  IfErrors 0 +3
    MessageBox MB_OK|MB_ICONSTOP "Cannot create the installation folder. Choose a writable folder." /SD IDOK
    Abort
  ; Verify the destination and all files before overwriting the current version.
  System::Call 'kernel32::GetCurrentProcessId() i .r0'
  ClearErrors
  FileOpen $1 "$INSTDIR\.kindness-write-check-$0.tmp" w
  ${If} ${Errors}
    MessageBox MB_OK|MB_ICONSTOP "The installation folder is not writable. Check its permissions and run Setup again." /SD IDOK
    Abort
  ${EndIf}
  FileClose $1
  Delete "$INSTDIR\.kindness-write-check-$0.tmp"
  !include "${CHECKFILE}"
  ClearErrors
  SetOverwrite on
  File /r "${APPDIR}\*"
  ${If} ${Errors}
    MessageBox MB_OK|MB_ICONSTOP "Setup could not copy all files. Close Kindness One and run Setup again." /SD IDOK
    Abort
  ${EndIf}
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
