#!/bin/bash
# full-detail build plus posed copy: sheet.sh <scratch dir> <fine cell> [coarse cell]
P=/opt/anaconda3/bin/python3; cd "$(dirname "$0")"; S_=../shared; export PYTHONPATH=$PWD:$PWD/../shared
$P build.py $1/full ${3:-.006} all --fine ${2:-.0018} --scales 1 --groups && $P pose.py $1/full $1/posed
