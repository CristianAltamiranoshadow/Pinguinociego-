#!/usr/bin/env bash
# Penguin Jump - Start backend server
# Frontend is served as static files from backend

PORT=${PORT:-3001}
echo "╔══════════════════════════════════════╗"
echo "║         PENGUIN JUMP 🐧              ║"
echo "║   Juego de plataformas para ciegos   ║"
echo "╚══════════════════════════════════════╝"
echo ""
echo "  Backend + Frontend: http://localhost:$PORT"
echo "  Presiona Ctrl+C para detener"
echo ""

cd "$(dirname "$0")/backend"
PORT=$PORT node server.js
