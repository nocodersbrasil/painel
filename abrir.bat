@echo off
setlocal
title Painel ABERTO neste computador - feche esta janela para fechar
cd /d "%~dp0"

if exist "%~dp0ferramentas\ver.py" goto procurar
echo.
echo Faltam arquivos do projeto ao lado deste abrir.bat.
echo Abra o abrir.bat que fica dentro da pasta do Painel.
goto falhou

:procurar
call "%~dp0ferramentas\achar-python.bat"
if defined PY312 goto abrir
echo.
echo Falta o Python 3.12, que o Transcritor (projeto 1) instala.
echo Abra o instalar.bat do Transcritor. Quando terminar, volte aqui.
goto falhou

:abrir
echo Abrindo o painel...
"%PY312%" -X utf8 "%~dp0ferramentas\ver.py" %*
if errorlevel 1 goto falhou
exit /b 0

:falhou
echo.
pause
exit /b 1
