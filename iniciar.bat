@echo off
title Gestao de Investimentos
cd /d "%~dp0"

if not exist "node_modules" (
    echo [INFO] Instalando dependencias...
    call npm ci
    if errorlevel 1 (
        echo.
        echo [ERRO] Falha ao instalar dependencias. Verifique se o Node.js 20+ esta instalado.
        pause
        exit /b 1
    )
)

echo [INFO] Gerando build atualizado...
call npm run build
if errorlevel 1 (
    echo.
    echo [ERRO] Build falhou. Verifique os erros acima.
    pause
    exit /b 1
)

echo.
echo  ==========================================
echo   Gestao de Investimentos
echo   http://localhost:3000
echo   Pressione Ctrl+C para encerrar
echo  ==========================================
echo.

call npm run preview -- --port 3000 --strictPort --open
