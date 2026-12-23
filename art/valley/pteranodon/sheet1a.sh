#!/bin/bash
# sheet1a.sh <build dir> <posed dir> <out dir> <prefix> <title> [extra shot flags]: the full review set and one labelled sheet
P=/opt/anaconda3/bin/python3; cd "$(dirname "$0")"; S_=../shared; export PYTHONPATH=$PWD:$PWD/../shared; N=$1; Q=$2; O=$3; X=$4; T=$5; shift 5; mkdir -p $O
m(){ case "$1" in *.glb*) echo "$1"; return;; esac; echo "$1/skin.npz $1/tooth.npz:tooth $1/vane.npz $1/eye.npz:eye $1/tongue.npz:tongue $1/claw.npz:claw"; }
$P $S_/shot.py $O/.n.png $(m $N) --set 1a_n --px 360 --studio --samples 28 --keep $O/$X "$@"
$P $S_/shot.py $O/.p.png $(m $Q) --set 1a_p --px 360 --studio --samples 28 --keep $O/$X "$@"
rm -f $O/.n.png $O/.p.png
S="${X}front.png::Front,,${X}rear.png::Rear"; [ -f $O/${X}overlay.png ] && S="$S,,${X}overlay.png::"
cd $O; $P "$OLDPWD/$S_/compose.py" ${X}sheet.png "$T" 2000 "${X}q.png::Relaxed pose" "${X}head.png::Head,,${X}rq.png::Rear three-quarter" "${X}hips.png::Hips and feet from behind,,${X}hipq.png::From the front, other side" "${X}side.png::Neutral side view, for measuring" "$S" "${X}top.png::Top"
