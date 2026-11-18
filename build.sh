#!/bin/bash
# Compila Último Refugio para Windows y macOS y crea los zips de descarga.
set -euo pipefail
cd "$(dirname "$0")"
OUT=dist
rm -rf "$OUT" && mkdir -p "$OUT/win/UltimoRefugio-Windows" "$OUT/mac/UltimoRefugio-Mac/juego"
go test ./...
LD="-X main.BUILD=$(date +%Y%m%d)"
GOOS=windows GOARCH=amd64 go build -trimpath -ldflags "$LD" -o "$OUT/win/UltimoRefugio-Windows/UltimoRefugio.exe" .
GOOS=darwin GOARCH=arm64 go build -trimpath -ldflags "$LD" -o "$OUT/mac/UltimoRefugio-Mac/juego/UltimoRefugio-AppleSilicon" .
GOOS=darwin GOARCH=amd64 go build -trimpath -ldflags "$LD" -o "$OUT/mac/UltimoRefugio-Mac/juego/UltimoRefugio-Intel" .
# LEEME con saltos de línea de Windows para el Bloc de notas
sed 's/$/\r/' paquete/LEEME.txt > "$OUT/win/UltimoRefugio-Windows/LEEME.txt"
cp paquete/LEEME.txt "$OUT/mac/UltimoRefugio-Mac/LEEME.txt"
cp paquete/Jugar.command "$OUT/mac/UltimoRefugio-Mac/Jugar.command"
chmod +x "$OUT/mac/UltimoRefugio-Mac/Jugar.command" "$OUT/mac/UltimoRefugio-Mac/juego/"*
mkdir -p descargas
rm -f descargas/UltimoRefugio-Windows.zip descargas/UltimoRefugio-Mac.zip
(cd "$OUT/win" && zip -qr -9 ../../descargas/UltimoRefugio-Windows.zip UltimoRefugio-Windows)
(cd "$OUT/mac" && zip -qr -9 ../../descargas/UltimoRefugio-Mac.zip UltimoRefugio-Mac)
ls -lh descargas/
