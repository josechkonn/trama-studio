; Instalador NSIS personalizado para TRAMA Studio (Windows)
; Verifica e instala Microsoft Visual C++ 2015-2022 Redistributable (x64) si falta en el sistema.

!macro customInstall
  DetailPrint "Comprobando librerías de Visual C++ (msvcp140.dll / vcomp140.dll)..."
  ${If} ${FileExists} "$SYSDIR\msvcp140.dll"
  ${AndIf} ${FileExists} "$SYSDIR\vcomp140.dll"
    DetailPrint "Microsoft Visual C++ Redistributable ya está presente."
  ${Else}
    DetailPrint "Instalando Microsoft Visual C++ 2015-2022 Redistributable (x64)..."
    InitPluginsDir
    File "/oname=$PLUGINSDIR\vc_redist.x64.exe" "${PROJECT_DIR}\build\win-redist\vc_redist.x64.exe"
    ExecWait '"$PLUGINSDIR\vc_redist.x64.exe" /install /passive /norestart' $0
    ${If} $0 != 0
    ${AndIf} $0 != 3010
    ${AndIf} $0 != 1638
      DetailPrint "Solicitando elevación para instalar Visual C++ Redistributable (código $0)..."
      ExecShellWait "runas" "$PLUGINSDIR\vc_redist.x64.exe" "/install /passive /norestart"
    ${EndIf}
  ${EndIf}
!macroend

; Updates launched from the app (--updated) must be quick and visible: keep the install mode of the existing
; installation instead of asking "who should this be installed for" again.
!macro customInstallMode
  ${if} ${isUpdated}
    ${if} $hasPerUserInstallation == "1"
      StrCpy $isForceCurrentInstall "1"
    ${elseif} $hasPerMachineInstallation == "1"
      StrCpy $isForceMachineInstall "1"
    ${endif}
  ${endif}
!macroend

; Finish page. On an update started with "Reiniciar y actualizar" (--updated --force-run) the page is skipped and
; TRAMA Studio reopens by itself, so the only screen the user sees is the progress bar. A first install, or an
; update applied on close, keeps the usual finish page with its "Run TRAMA Studio" checkbox.
!macro customFinishPage
  Function tramaAbrirApp
    ${if} ${isUpdated}
      StrCpy $1 "--updated"
    ${else}
      StrCpy $1 ""
    ${endif}
    ${StdUtils.ExecShellAsUser} $0 "$launchLink" "open" "$1"
  FunctionEnd

  Function tramaFinPre
    ${if} ${isUpdated}
    ${andIf} ${isForceRun}
      HideWindow
      Call tramaAbrirApp
      Abort
    ${endif}
  FunctionEnd

  !define MUI_PAGE_CUSTOMFUNCTION_PRE tramaFinPre
  !define MUI_FINISHPAGE_RUN
  !define MUI_FINISHPAGE_RUN_FUNCTION "tramaAbrirApp"
  !insertmacro MUI_PAGE_FINISH
!macroend
