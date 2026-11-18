#!/bin/bash
# Lanzador de Último Refugio para macOS.
cd "$(dirname "$0")" || exit 1
# Quita la marca de "descargado de internet" para que macOS no bloquee el juego.
xattr -dr com.apple.quarantine . 2>/dev/null
if [ "$(uname -m)" = "arm64" ]; then
  BIN="./juego/UltimoRefugio-AppleSilicon"
else
  BIN="./juego/UltimoRefugio-Intel"
fi
chmod +x "$BIN" 2>/dev/null
exec "$BIN" "$@"
