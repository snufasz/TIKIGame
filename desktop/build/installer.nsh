; the installer asks where to put the game, and nothing else (always just for you, so updates never need an administrator)
!macro customInstallMode
  StrCpy $isForceCurrentInstall "1"
!macroend

!ifndef BUILD_UNINSTALLER
  !define MUI_DIRECTORYPAGE_TEXT_TOP "Choose where to install the game. Any folder of your own will do. Program Files and Windows won't: they need an administrator every time the game updates."

  ; Next stays grey on those
  Function .onVerifyInstDir
    Push $R7
    Push $R8
    StrLen $R7 $PROGRAMFILES64
    StrCpy $R8 $INSTDIR $R7
    StrCmp $R8 $PROGRAMFILES64 no
    StrLen $R7 $WINDIR
    StrCpy $R8 $INSTDIR $R7
    StrCmp $R8 $WINDIR no
    Pop $R8
    Pop $R7
    Return
    no:
    Pop $R8
    Pop $R7
    Abort
  FunctionEnd
!endif
