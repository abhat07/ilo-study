#!/bin/sh
# Draw the valley from above:  art/valley/world/map.sh FOLDER
set -e; cd "$(dirname "$0")/../../.."; mkdir -p "$1"
npx esbuild art/valley/world/map.ts --bundle --platform=node --format=esm --outfile="$1/map.mjs" --log-level=error; node "$1/map.mjs" "$1"; python3 art/valley/world/map.py "$1"
