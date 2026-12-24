@echo off
chcp 65001 >nul
cd /d "%~dp0"
python share_public.py
pause
