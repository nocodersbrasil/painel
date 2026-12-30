@echo off
setlocal
title Painel: preparar a pasta que vai para a internet
cd /d "%~dp0"

if exist "%~dp0ferramentas\publicar.py" goto procurar
echo.
echo Faltam arquivos do projeto ao lado deste publicar.bat.
echo Abra o publicar.bat que fica dentro da pasta do Painel.
goto falhou

:procurar
call "%~dp0ferramentas\achar-python.bat"
if defined PY312 goto abrir
echo.
echo Falta o Python 3.12, que o Transcritor (projeto 1) instala.
echo Abra o instalar.bat do Transcritor. Quando terminar, volte aqui.
goto falhou

:abrir
echo Preparando a pasta do site...
"%PY312%" -X utf8 "%~dp0ferramentas\publicar.py" %*
if errorlevel 1 goto falhou
echo.
pause
exit /b 0

:falhou
echo.
pause
exit /b 1
