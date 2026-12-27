!macro customInstall
  WriteRegStr SHCTX "Software\Classes\KrajHTML" "" "Kraj HTML Document"
  WriteRegStr SHCTX "Software\Classes\KrajHTML\shell\open\command" "" '"$INSTDIR\Kraj.exe" "%1"'
  WriteRegStr SHCTX "Software\Classes\KrajURL" "" "Kraj Web Link"
  WriteRegStr SHCTX "Software\Classes\KrajURL" "URL Protocol" ""
  WriteRegStr SHCTX "Software\Classes\KrajURL\shell\open\command" "" '"$INSTDIR\Kraj.exe" "%1"'
  WriteRegStr SHCTX "Software\Clients\StartMenuInternet\Kraj\shell\open\command" "" '"$INSTDIR\Kraj.exe"'
  WriteRegStr SHCTX "Software\Clients\StartMenuInternet\Kraj\Capabilities" "ApplicationName" "Kraj"
  WriteRegStr SHCTX "Software\Clients\StartMenuInternet\Kraj\Capabilities" "ApplicationDescription" "Kraj web browser"
  WriteRegStr SHCTX "Software\Clients\StartMenuInternet\Kraj\Capabilities\URLAssociations" "http" "KrajURL"
  WriteRegStr SHCTX "Software\Clients\StartMenuInternet\Kraj\Capabilities\URLAssociations" "https" "KrajURL"
  WriteRegStr SHCTX "Software\Clients\StartMenuInternet\Kraj\Capabilities\FileAssociations" ".htm" "KrajHTML"
  WriteRegStr SHCTX "Software\Clients\StartMenuInternet\Kraj\Capabilities\FileAssociations" ".html" "KrajHTML"
  WriteRegStr SHCTX "Software\RegisteredApplications" "Kraj" "Software\Clients\StartMenuInternet\Kraj\Capabilities"
!macroend

!macro customUnInstall
  DeleteRegValue SHCTX "Software\RegisteredApplications" "Kraj"
  DeleteRegKey SHCTX "Software\Clients\StartMenuInternet\Kraj"
  DeleteRegKey SHCTX "Software\Classes\KrajHTML"
  DeleteRegKey SHCTX "Software\Classes\KrajURL"
!macroend
