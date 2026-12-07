@echo off
rem Copies the PurpleOS settings that were saved while PurpleOS ran from inside the Claude app
rem (Windows redirects a Store app's %APPDATA% writes into its package folder) into the real
rem %APPDATA%\PurpleOS, so PurpleOS started by Windows sees them. Run it from Explorer.
set SRC=%LOCALAPPDATA%\Packages\Claude_pzs8sxrjxfjjc\LocalCache\Roaming\PurpleOS
set DST=%APPDATA%\PurpleOS
if not exist "%SRC%\purpleos-config.json" exit /b 0
if not exist "%DST%" mkdir "%DST%"
if exist "%DST%\purpleos-config.json" copy /y "%DST%\purpleos-config.json" "%DST%\purpleos-config.before-migration.json" >nul
copy /y "%SRC%\purpleos-config.json" "%DST%\purpleos-config.json" >nul
copy /y "%SRC%\purpleos-config.json" "%DST%\purpleos-config.backup.json" >nul
copy /y "%SRC%\library-cache.json" "%DST%\library-cache.json" >nul
xcopy /e /i /y /q "%SRC%\Local Storage" "%DST%\Local Storage" >nul
rem show the result (real file) so it can be checked
type "%DST%\purpleos-config.json" > "%~dp0migrated-config-check.txt"
