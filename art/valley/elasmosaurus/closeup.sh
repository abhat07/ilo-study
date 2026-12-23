#!/bin/bash
# closeup.sh <scratch dir> <name> <px> <views> [build flags]: head only, quick
P=/opt/anaconda3/bin/python3; cd "$(dirname "$0")"; S_=../shared; export PYTHONPATH=$PWD:$PWD/../shared; D=$1/$2; O=$1/$2.png; X=$3; W=$4; shift 4
$P build.py $D .004 head --fine .0018 "$@" > /dev/null && $P $S_/shot.py $O $D/skin.npz $D/tooth.npz:tooth $D/vane.npz $D/eye.npz:eye $D/tongue.npz:tongue $D/claw.npz:claw --set headx --only $W --px $X --samples 12
