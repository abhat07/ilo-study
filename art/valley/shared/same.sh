#!/bin/bash
# same.sh SCRATCH   Do both approved animals still rig and walk exactly as approved? Compares with walks.sha256, byte for byte. About 35 seconds.
# same.sh SCRATCH --accept   record a new baseline, only after the user has approved a change
H=$(cd "$(dirname "$0")" && pwd); S=$1; mkdir -p $S/baryonyx $S/triceratops; S=$(cd $S && pwd); export PYTHONPATH=$H
$H/../baryonyx/try.sh $S/baryonyx walk slow turn spot stop idle bend blink > $S/baryonyx.txt 2>&1 &
$H/../triceratops/try.sh $S/triceratops walk slow turn spot stop idle look blink > $S/triceratops.txt 2>&1 & wait
grep FAILED $S/baryonyx.txt $S/triceratops.txt && exit 1
cd $S; [ "$2" = --accept ] && { shasum -a 256 {baryonyx,triceratops}/*.{glb,json} > $H/walks.sha256; echo "new baseline recorded"; exit; }
shasum -a 256 -c $H/walks.sha256 --quiet && for a in baryonyx triceratops; do cmp $a/r.glb $H/../$a/$a-walk.glb || exit 1; done && echo "both animals identical to the approved walks"
