@echo off
setlocal
title Ligar este PC ao painel
cd /d "%~dp0"

if exist "%~dp0pc\programa.py" goto procurar
echo.
echo Faltam arquivos do projeto ao lado deste ligar-pc.bat.
echo Abra o ligar-pc.bat que fica dentro da pasta do Painel.
goto falhou

:procurar
call "%~dp0ferramentas\achar-python.bat"
if defined PY312 goto abrir
echo.
echo Falta o Python 3.12, que o Transcritor (projeto 1) instala.
echo Abra o instalar.bat do Transcritor. Quando terminar, volte aqui.
goto falhou

:abrir
echo Abrindo o programa do painel...
rem O pythonw abre so a janela do programa, sem esta janela preta.
for %%Q in ("%PY312%") do start "" "%%~dpQpythonw.exe" -X utf8 "%~dp0pc\programa.py"
exit /b 0

:falhou
echo.
pause
exit /b 1
