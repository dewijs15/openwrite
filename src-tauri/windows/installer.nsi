; OpenWrite — NSIS-installer voor Windows x64 (installatie per gebruiker, geen beheerdersrechten nodig).
;
; Bouwen (vanaf de projectmap, met makensis op Linux, macOS of Windows):
;   makensis -DAPP_EXE=release\windows\openwrite.exe ^
;            -DICON_FILE=src-tauri\icons\icon.ico ^
;            -DWEBVIEW2_BOOTSTRAPPER=MicrosoftEdgeWebview2Setup.exe ^
;            -DOUTFILE=release\windows\OpenWrite_1.0.0_x64-setup.exe ^
;            src-tauri\windows\installer.nsi
;
; De installer plaatst OpenWrite in %LOCALAPPDATA%\OpenWrite, maakt snelkoppelingen
; in het startmenu en op het bureaublad, controleert of de WebView2 Runtime aanwezig is
; en registreert de app onder Software\Microsoft\Windows\CurrentVersion\Uninstall.

Unicode true
!include "MUI2.nsh"
!include "LogicLib.nsh"
!include "FileFunc.nsh"
!include "x64.nsh"

!ifndef APP_EXE
  !error "Definieer APP_EXE (pad naar openwrite.exe)."
!endif
!ifndef ICON_FILE
  !error "Definieer ICON_FILE (pad naar icon.ico)."
!endif
!ifndef WEBVIEW2_BOOTSTRAPPER
  !error "Definieer WEBVIEW2_BOOTSTRAPPER (pad naar MicrosoftEdgeWebview2Setup.exe)."
!endif
!ifndef OUTFILE
  !error "Definieer OUTFILE (pad naar de installer)."
!endif

!define APPNAME "OpenWrite"
!define COMPANY "OpenWrite"
!define VERSION "1.0.0"
!define UNINSTKEY "Software\Microsoft\Windows\CurrentVersion\Uninstall\OpenWrite"

Name "${APPNAME} ${VERSION}"
OutFile "${OUTFILE}"
InstallDir "$LOCALAPPDATA\${APPNAME}"
InstallDirRegKey HKCU "Software\OpenWrite" "InstallDir"
RequestExecutionLevel user
SetCompressor /SOLID lzma

VIProductVersion "1.0.0.0"
VIAddVersionKey "ProductName" "${APPNAME}"
VIAddVersionKey "ProductVersion" "${VERSION}"
VIAddVersionKey "FileDescription" "Installatieprogramma voor ${APPNAME}"
VIAddVersionKey "FileVersion" "${VERSION}"
VIAddVersionKey "CompanyName" "${COMPANY}"
VIAddVersionKey "LegalCopyright" "© ${COMPANY}"

!define MUI_ICON "${ICON_FILE}"
!define MUI_UNICON "${ICON_FILE}"
!define MUI_ABORTWARNING
!define MUI_FINISHPAGE_RUN "$INSTDIR\openwrite.exe"
!insertmacro MUI_PAGE_WELCOME
!insertmacro MUI_PAGE_INSTFILES
!insertmacro MUI_PAGE_FINISH
!insertmacro MUI_UNPAGE_CONFIRM
!insertmacro MUI_UNPAGE_INSTFILES
!insertmacro MUI_LANGUAGE "Dutch"
!insertmacro MUI_LANGUAGE "English"

Section "OpenWrite" SecMain
  SectionIn RO
  SetShellVarContext current
  SetOutPath "$INSTDIR"
  SetOverwrite on
  File "/oname=openwrite.exe" "${APP_EXE}"
  WriteUninstaller "$INSTDIR\uninstall.exe"

  CreateDirectory "$SMPROGRAMS\OpenWrite"
  CreateShortcut "$SMPROGRAMS\OpenWrite\OpenWrite.lnk" "$INSTDIR\openwrite.exe" "" "$INSTDIR\openwrite.exe" 0
  CreateShortcut "$DESKTOP\OpenWrite.lnk" "$INSTDIR\openwrite.exe" "" "$INSTDIR\openwrite.exe" 0

  WriteRegStr HKCU "Software\OpenWrite" "InstallDir" "$INSTDIR"
  WriteRegStr HKCU "Software\OpenWrite" "Version" "${VERSION}"

  WriteRegStr HKCU "${UNINSTKEY}" "DisplayName" "${APPNAME}"
  WriteRegStr HKCU "${UNINSTKEY}" "DisplayVersion" "${VERSION}"
  WriteRegStr HKCU "${UNINSTKEY}" "Publisher" "${COMPANY}"
  WriteRegStr HKCU "${UNINSTKEY}" "DisplayIcon" "$INSTDIR\openwrite.exe"
  WriteRegStr HKCU "${UNINSTKEY}" "InstallLocation" "$INSTDIR"
  WriteRegStr HKCU "${UNINSTKEY}" "UninstallString" '"$INSTDIR\uninstall.exe"'
  WriteRegStr HKCU "${UNINSTKEY}" "QuietUninstallString" '"$INSTDIR\uninstall.exe" /S'
  WriteRegDWORD HKCU "${UNINSTKEY}" "NoModify" 1
  WriteRegDWORD HKCU "${UNINSTKEY}" "NoRepair" 1
  ${GetSize} "$INSTDIR" "/S=0K" $0 $1 $2
  WriteRegDWORD HKCU "${UNINSTKEY}" "EstimatedSize" "$0"
SectionEnd

Section "WebView2 Runtime" SecWebView2
  SectionIn RO
  ; WebView2 is standaard aanwezig op Windows 11 en meestal ook op Windows 10.
  ; Alleen als het ontbreekt, wordt de officiële Microsoft-bootstrapper uitgevoerd.
  SetRegView 64
  ReadRegStr $0 HKLM "SOFTWARE\WOW6432Node\Microsoft\EdgeUpdate\Clients\{F3017226-FE2A-4295-8BDF-00C3A9A7E4C5}" "pv"
  ReadRegStr $1 HKCU "SOFTWARE\Microsoft\EdgeUpdate\Clients\{F3017226-FE2A-4295-8BDF-00C3A9A7E4C5}" "pv"
  ${If} $0 == ""
  ${AndIf} $1 == ""
    DetailPrint "WebView2 Runtime installeren..."
    InitPluginsDir
    File "/oname=$PLUGINSDIR\MicrosoftEdgeWebview2Setup.exe" "${WEBVIEW2_BOOTSTRAPPER}"
    ExecWait '"$PLUGINSDIR\MicrosoftEdgeWebview2Setup.exe" /silent /install' $2
    DetailPrint "WebView2-bootstrapper afgerond (code $2)."
  ${Else}
    DetailPrint "WebView2 Runtime is al aanwezig (versie $0$1)."
  ${EndIf}
  SetRegView 32
SectionEnd

Section "Uninstall"
  SetShellVarContext current
  Delete "$INSTDIR\openwrite.exe"
  Delete "$INSTDIR\uninstall.exe"
  RMDir "$INSTDIR"
  Delete "$SMPROGRAMS\OpenWrite\OpenWrite.lnk"
  RMDir "$SMPROGRAMS\OpenWrite"
  Delete "$DESKTOP\OpenWrite.lnk"
  DeleteRegKey HKCU "Software\OpenWrite"
  DeleteRegKey HKCU "${UNINSTKEY}"
SectionEnd
