#!/bin/bash
# pack.sh   make the small copies that the page loads (art/valley/pack) from every finished walk and far file
cd "$(dirname "$0")/.."; mkdir -p pack; for f in */*-walk.glb scene/*-far.glb; do node shared/pack.mjs $f pack/$(basename $f) & done; wait
