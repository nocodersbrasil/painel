@echo off
rem ------------------------------------------------------------
rem Procura um Python 3.12 de 64 bits e guarda em PY312.
rem Usado pelo abrir.bat e pelo ligar-pc.bat.
rem ------------------------------------------------------------
set "PY312="
set "PYTHON_MANAGER_AUTOMATIC_INSTALL=false"
call :testar "%LOCALAPPDATA%\Programs\Python\Python312\python.exe"
call :testar "%ProgramFiles%\Python312\python.exe"
if defined PY312 exit /b 0
for /f "delims=" %%P in ('py -3.12 -c "import sys; print(sys.executable)" 2^>nul') do call :testar "%%P"
if defined PY312 exit /b 0
for /f "delims=" %%P in ('where python 2^>nul') do call :testar "%%P"
exit /b 0

:testar
if defined PY312 exit /b 0
if not exist "%~1" exit /b 0
"%~1" -c "import sys; sys.exit(not (sys.version_info[:2] == (3, 12) and sys.maxsize > 2**32))" >nul 2>nul
if errorlevel 1 exit /b 0
set "PY312=%~1"
exit /b 0
