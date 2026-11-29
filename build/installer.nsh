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
