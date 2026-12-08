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
; kept unless someone asks. When an update replaces the old version, its uninstaller runs silently with
; --updated: the page is never shown then, and nothing of the library is touched.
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
