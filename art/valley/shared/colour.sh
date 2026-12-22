#!/bin/bash
# colour.sh <scratch dir>: copy the grey build, paint it, pose the painted copy. The grey build is never touched.
P=/opt/anaconda3/bin/python3; cd "$(dirname "$0")"; S_=../shared; export PYTHONPATH=$PWD:$PWD/../shared; mkdir -p $1/c; cp $1/full/*.npz $1/c/ && $P paint.py $1/c && $P pose.py $1/c $1/cp
