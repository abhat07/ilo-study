#!/bin/bash
# game.sh <scratch dir> <out.glb> [triangles] [body px] [head px]
P=/opt/anaconda3/bin/python3; cd "$(dirname "$0")"; S_=../shared; export PYTHONPATH=$PWD:$PWD/../shared; D=$1/game; mkdir -p $D
[ -f $D/src/skin.npz ] || $P build.py $D/src .012 all --fine .0045 --groups
$P game_parts.py parts $D $1/c && /Applications/Blender.app/Contents/MacOS/Blender -b -P $S_/game.py -- $D $1/c $2 ${3:-31000} ${4:-2048} ${5:-2048} 2>&1 | grep -E '>>|Error|error|line ' 
[ ! -f rig.py ] || $P rig.py $2 ${2%.glb}-walk.glb     # skeleton and skin weights
