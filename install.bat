@echo off
setlocal
chcp 65001 >nul

set "EXT_ID=com.zwissknife"
set "SRC=%~dp0"
if "%SRC:~-1%"=="\" set "SRC=%SRC:~0,-1%"
set "EXT_DIR=%APPDATA%\Adobe\CEP\extensions"
set "DEST=%EXT_DIR%\%EXT_ID%"

echo ZwissKnife installer (Windows)
echo ---------------------------------------------
echo Source : %SRC%
echo Target : %DEST%
echo.

if not exist "%SRC%\CSXS\manifest.xml" (
    echo ERROR: CSXS\manifest.xml not found next to install.bat.
    echo Unzip the whole ZwissKnife folder first, then run install.bat from it.
    echo.
    pause
    exit /b 1
)

tasklist /FI "IMAGENAME eq AfterFX.exe" 2>nul | find /I "AfterFX.exe" >nul
if not errorlevel 1 (
    echo Note: After Effects is running. Restart it after the install.
    echo.
)

echo Enabling CEP PlayerDebugMode (CSXS.6 - CSXS.17)...
for %%V in (6 7 8 9 10 11 12 13 14 15 16 17) do (
    reg add "HKCU\Software\Adobe\CSXS.%%V" /v PlayerDebugMode /t REG_SZ /d 1 /f >nul 2>&1
)

if not exist "%EXT_DIR%" mkdir "%EXT_DIR%"

if exist "%DEST%" (
    echo Removing previous version...
    rmdir "%DEST%" >nul 2>&1
    if exist "%DEST%" rmdir /s /q "%DEST%"
)

echo Copying panel files...
robocopy "%SRC%" "%DEST%" /E /NFL /NDL /NJH /NJS /NP /XD _research _re tests .git /XF install.bat uninstall.bat install.sh uninstall.sh INSTALL.txt .debug .DS_Store build-compact-ffx.py >nul
if errorlevel 8 (
    echo ERROR: copying failed. Check that you can write to:
    echo   %EXT_DIR%
    echo.
    pause
    exit /b 1
)

if not exist "%DEST%\CSXS\manifest.xml" (
    echo ERROR: the panel was not copied correctly.
    echo.
    pause
    exit /b 1
)

echo.
echo Done. Restart After Effects, then open:
echo   Window ^> Extensions ^> ZwissKnife
echo.
pause
