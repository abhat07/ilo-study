#!/bin/bash
# go.sh <scratch dir> <region> <cell> <view set> <px> [extra build flags] : build a region and render one tiled sheet
P=/opt/anaconda3/bin/python3; S=$1/$2; cd "$(dirname "$0")"
A=("$@"); $P build.py $S $3 $2 "${A[@]:5}" && $P shot.py $1/$2_$4.png $S/skin.npz $S/teeth.npz:tooth $S/eye.npz:eye $S/tongue.npz:tongue $S/claw.npz:claw --set $4 --px $5
