@echo off
set "FFMPEG_BIN=C:\Users\Mayn\AppData\Local\Microsoft\WinGet\Packages\Gyan.FFmpeg_Microsoft.Winget.Source_8wekyb3d8bbwe\ffmpeg-8.0.1-full_build\bin"
set "TESSERACT_BIN=C:\Program Files\Tesseract-OCR"
if exist "%FFMPEG_BIN%\ffmpeg.exe" set "PATH=%FFMPEG_BIN%;%PATH%"
if exist "%TESSERACT_BIN%\tesseract.exe" set "PATH=%TESSERACT_BIN%;%PATH%"
powershell -ExecutionPolicy Bypass -File "%~dp0api-server.ps1"
