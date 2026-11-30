#!/bin/sh
# Adatépítés: a src/ mappából futtatva előállítja a web/src/generated/*.json fájlokat (ugyanaz, mint a web/ alatt az npm run data).
set -e
cd "$(dirname "$0")"
python3 build_data.py
python3 export_web.py
rm -f data.json
