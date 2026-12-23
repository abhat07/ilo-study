#!/bin/bash
# see.sh <build or .glb> <out.png> <view set> [shot flags]: one contact sheet, every piece included
P=/opt/anaconda3/bin/python3; cd "$(dirname "$0")"; export PYTHONPATH=$PWD:$PWD/../shared; N=$1; O=$2; W=$3; shift 3
case "$N" in *.glb*) M=$N;; *) M="$N/skin.npz $N/eye.npz:eye $N/tongue.npz:tongue $N/claw.npz:claw"; [ -f $N/tooth.npz ] && M="$M $N/tooth.npz:tooth"; [ -f $N/vane.npz ] && M="$M $N/vane.npz";; esac
$P ../shared/shot.py $O $M --set $W "$@"
