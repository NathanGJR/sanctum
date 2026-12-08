; Windows installer extras (electron-builder NSIS).
!include nsDialogs.nsh

; Sanctum's small web server feeds the vMix overlay and the phone remote. Allow it through Windows Firewall
; up front, so nobody has to answer the firewall question on a Sunday morning. It only listens while the
; stream overlay or the phone remote is switched on in Settings, and the remote needs its PIN.
!macro customInstall
  nsExec::Exec 'netsh advfirewall firewall delete rule name="Sanctum"'
  nsExec::Exec 'netsh advfirewall firewall add rule name="Sanctum" dir=in action=allow program="$INSTDIR\Sanctum.exe" enable=yes profile=any'
!macroend

; Uninstalling: after the welcome page, a page asks whether to delete the library too (songs, playlists,
; themes, photos, videos, slides, Bibles, names and settings). The box starts unticked, so the library is
; kept unless someone asks. A last page says what is about to happen and starts only when Uninstall is clicked.
; When an update replaces the old version, its uninstaller runs silently with --updated: these pages are never
; shown then, and nothing of the library is touched.
!macro customUnWelcomePage
  !insertmacro MUI_UNPAGE_WELCOME

  Var sanctumDeleteLibrary
  Var sanctumLibraryBox

  Function un.sanctumLibraryPage
    ${if} ${isUpdated}
      Abort
    ${endIf}
    !insertmacro MUI_HEADER_TEXT "Your Sanctum library" "Keep it on this computer, or delete it too."
    nsDialogs::Create 1018
    Pop $0
    ${if} $0 == error
      Abort
    ${endIf}
    ${NSD_CreateLabel} 0 0 100% 36u "Your songs, playlists, themes, photos, videos, slides, Bibles, names and settings are kept unless you tick the box below. They are all still there if you install Sanctum again."
    Pop $0
    ${NSD_CreateCheckbox} 0 44u 100% 12u "&Also delete my Sanctum library from this computer"
    Pop $sanctumLibraryBox
    ${if} $sanctumDeleteLibrary == "1"
      ${NSD_Check} $sanctumLibraryBox
    ${endIf}
    ${NSD_CreateLabel} 0 64u 100% 44u "Deleting cannot be undone. To keep a copy, click Cancel and use Settings > Backup && help > Save a full backup in Sanctum first. Backups you have already saved, for example on a USB stick, are never touched."
    Pop $0
    nsDialogs::Show
  FunctionEnd

  Function un.sanctumLibraryLeave
    ${NSD_GetState} $sanctumLibraryBox $0
    ${if} $0 == ${BST_CHECKED}
      StrCpy $sanctumDeleteLibrary "1"
    ${else}
      StrCpy $sanctumDeleteLibrary "0"
    ${endIf}
  FunctionEnd

  UninstPage custom un.sanctumLibraryPage un.sanctumLibraryLeave

  ; Then a confirmation: what is about to happen, and an Uninstall button. Nothing is removed before it is
  ; clicked, and deleting the library asks once more.
  Function un.sanctumConfirmPage
    ${if} ${isUpdated}
      Abort
    ${endIf}
    !insertmacro MUI_HEADER_TEXT "Ready to uninstall Sanctum" "Nothing has been removed yet."
    nsDialogs::Create 1018
    Pop $0
    ${if} $0 == error
      Abort
    ${endIf}
    ${NSD_CreateLabel} 0 0 100% 10u "Sanctum will be removed from:"
    Pop $0
    ${NSD_CreateLabel} 8u 12u 100% 10u "$INSTDIR"
    Pop $0
    ${if} $sanctumDeleteLibrary == "1"
      ${NSD_CreateLabel} 0 32u 100% 30u "Your Sanctum library will be deleted too: songs, playlists, themes, photos, videos, slides, Bibles, names and settings. This cannot be undone."
      Pop $0
      CreateFont $1 "$(^Font)" "$(^FontSize)" "700"
      SendMessage $0 ${WM_SETFONT} $1 1
    ${else}
      ${NSD_CreateLabel} 0 32u 100% 30u "Your Sanctum library is kept on this computer, so it is all still there if you install Sanctum again."
      Pop $0
    ${endIf}
    ${NSD_CreateLabel} 0 70u 100% 20u "Click Uninstall to start. Click Back to change your answer, or Cancel to keep Sanctum."
    Pop $0
    GetDlgItem $0 $HWNDPARENT 1
    SendMessage $0 ${WM_SETTEXT} 0 "STR:&Uninstall"
    nsDialogs::Show
  FunctionEnd

  Function un.sanctumConfirmLeave
    ${if} $sanctumDeleteLibrary == "1"
      MessageBox MB_YESNO|MB_ICONEXCLAMATION|MB_DEFBUTTON2 "Delete your Sanctum library for good?$\r$\n$\r$\nYour songs, playlists, themes, photos, videos, slides, Bibles, names and settings will be deleted from this computer. This cannot be undone." IDYES +2
      Abort
    ${endIf}
  FunctionEnd

  UninstPage custom un.sanctumConfirmPage un.sanctumConfirmLeave
!macroend

!macro customUnInstall
  nsExec::Exec 'netsh advfirewall firewall delete rule name="Sanctum"'
  ${ifNot} ${isUpdated}
  ${andIf} $sanctumDeleteLibrary == "1"
    ; Electron keeps each Windows user's data in their own AppData, even when Sanctum is installed for
    ; everyone: %APPDATA%\Sanctum holds the library, and %LOCALAPPDATA%\sanctum-updater downloaded updates.
    ${if} $installMode == "all"
      SetShellVarContext current
    ${endIf}
    DetailPrint "Deleting the Sanctum library..."
    RMDir /r "$APPDATA\Sanctum"
    RMDir /r "$LOCALAPPDATA\sanctum-updater"
    ${if} $installMode == "all"
      SetShellVarContext all
    ${endIf}
  ${endIf}
!macroend
