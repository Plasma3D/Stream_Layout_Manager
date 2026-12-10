; Windows installer for Stream Layout Manager (Inno Setup 6).
; Build the app first (npm run package), then:
;   "%LOCALAPPDATA%\Programs\Inno Setup 6\ISCC.exe" installer\setup.iss
; Output: dist\installer\Stream-Layout-Manager-Setup-v<version>.exe
; Saved data lives in %APPDATA% and is never touched by install or uninstall.

#define AppName "Stream Layout Manager"
#ifndef AppVersion
#define AppVersion "1.11.0"
#endif
#define AppExe "Stream Layout Manager.exe"
#define BuildDir "..\dist\Stream Layout Manager-win32-x64"

[Setup]
AppId={{6B1F3C2E-8D4A-4E7B-9C51-2F7A0D9E4B13}
AppName={#AppName}
AppVersion={#AppVersion}
AppVerName={#AppName} {#AppVersion}
AppPublisher=Plasma3D
AppPublisherURL=https://github.com/Plasma3D/Stream_Layout_Manager
DefaultDirName={autopf}\{#AppName}
DefaultGroupName={#AppName}
DisableProgramGroupPage=yes
; installs for this user without admin rights; the dialog lets an admin install for everyone
PrivilegesRequired=lowest
PrivilegesRequiredOverridesAllowed=dialog
ArchitecturesAllowed=x64compatible
ArchitecturesInstallIn64BitMode=x64compatible
OutputDir=..\dist\installer
OutputBaseFilename=Stream-Layout-Manager-Setup-v{#AppVersion}
SetupIconFile=..\assets\icon.ico
UninstallDisplayIcon={app}\{#AppExe}
Compression=lzma2/max
SolidCompression=yes
WizardStyle=modern
; closes the running app before updating its files
CloseApplications=yes
RestartApplications=no

[Tasks]
Name: "desktopicon"; Description: "{cm:CreateDesktopIcon}"; GroupDescription: "{cm:AdditionalIcons}"

[Files]
Source: "{#BuildDir}\*"; DestDir: "{app}"; Flags: ignoreversion recursesubdirs createallsubdirs

[InstallDelete]
; drop files of the previous version so nothing stale is left behind
Type: filesandordirs; Name: "{app}\resources"
Type: filesandordirs; Name: "{app}\locales"

[Icons]
Name: "{group}\{#AppName}"; Filename: "{app}\{#AppExe}"
Name: "{group}\Uninstall {#AppName}"; Filename: "{uninstallexe}"
Name: "{autodesktop}\{#AppName}"; Filename: "{app}\{#AppExe}"; Tasks: desktopicon

[Run]
Filename: "{app}\{#AppExe}"; Description: "{cm:LaunchProgram,{#AppName}}"; Flags: nowait postinstall skipifsilent
; auto-update (updater.js) runs the installer with /SILENT /RELAUNCH: open the app again afterwards
Filename: "{app}\{#AppExe}"; Flags: nowait runasoriginaluser; Check: Relaunch

[Code]
function Relaunch: Boolean;
var i: Integer;
begin
  Result := False;
  for i := 1 to ParamCount do
    if CompareText(ParamStr(i), '/RELAUNCH') = 0 then Result := True;
end;
