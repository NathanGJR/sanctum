; Windows installer extras (electron-builder NSIS).
; Sanctum's small web server feeds the vMix overlay and the phone remote. Allow it through Windows Firewall
; up front, so nobody has to answer the firewall question on a Sunday morning. It only listens while the
; stream overlay or the phone remote is switched on in Settings, and the remote needs its PIN.
!macro customInstall
  nsExec::Exec 'netsh advfirewall firewall delete rule name="Sanctum"'
  nsExec::Exec 'netsh advfirewall firewall add rule name="Sanctum" dir=in action=allow program="$INSTDIR\Sanctum.exe" enable=yes profile=any'
!macroend

!macro customUnInstall
  nsExec::Exec 'netsh advfirewall firewall delete rule name="Sanctum"'
!macroend
