@echo off
setlocal
chcp 65001 >nul

set "EXT_ID=com.zwissknife"
set "DEST=%APPDATA%\Adobe\CEP\extensions\%EXT_ID%"

echo Removing ZwissKnife: %DEST%
if exist "%DEST%" (
    rmdir "%DEST%" >nul 2>&1
    if exist "%DEST%" rmdir /s /q "%DEST%"
    if exist "%DEST%" (
        echo Could not remove it. Close After Effects and run uninstall.bat again.
    ) else (
        echo Removed.
    )
) else (
    echo Nothing to remove.
)
echo.
echo (PlayerDebugMode was left enabled.)
echo.
pause
