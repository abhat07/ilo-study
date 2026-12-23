#!/bin/bash
# try.sh <scratch> [cases...]   rig once, then play and measure every movement case side by side (NORIG=1 keeps the last rig)
cd "$(dirname "$0")"; S_=../shared; export PYTHONPATH=$PWD:$PWD/../shared; S=$1; shift; P=/opt/anaconda3/bin/python3; export PATH=$HOME/.local/node/bin:$PATH OMP_NUM_THREADS=2
[ "$NORIG" ] || $P rig.py $(basename $PWD).glb $S/r.glb || exit 1
for c in ${@:-walk slow turn spot stop idle}; do (node $S_/dump.mjs $S/r.glb $S/$c.json $c 60 && $P $S_/measure.py $S/r.glb $S/$c.json || echo "FAILED $c") & done; wait
