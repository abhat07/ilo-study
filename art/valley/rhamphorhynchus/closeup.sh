#!/bin/bash
# closeup.sh <scratch dir> <name> <px> <views> [build flags]: head only, quick
P=/opt/anaconda3/bin/python3; cd "$(dirname "$0")"; S_=../shared; export PYTHONPATH=$PWD:$PWD/../shared; D=$1/$2; O=$1/$2.png; X=$3; W=$4; shift 4
$P build.py $D .0045 head --fine .0026 "$@" > /dev/null && $P $S_/shot.py $O $D/skin.npz $D/tooth.npz:tooth $D/eye.npz:eye $D/tongue.npz:tongue --set headx --only $W --px $X --samples 12
