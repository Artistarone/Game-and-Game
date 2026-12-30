#!/bin/bash
# shots.sh <out png> <cols> <width> "<env...>|<times>" ... : each part is played by one process (four at a time)
O=$1; C=$2; WI=$3; shift 3; D=$(mktemp -d); mkdir $D/all; i=0
for p in "$@"; do e=${p%%|*}; t=${p##*|}; (env ROBOT=${ROBOT:-1} $e SCENE=res://play.tscn AT=$t LIMIT=${LIMIT:-140} LINES_=8 /home/user/film/film.sh $D/$i ${W:-960} ${H:-540} 2>&1 | grep -v "godot-cpu\|^played\|RIDs\|_free_rids") & i=$((i+1)); [ $((i%4)) = 0 ] && wait; done; wait
n=$i; for i in $(seq 0 $((n-1))); do for f in $D/$i/*.png; do [ -f $f ] && cp $f $D/all/f$(printf %02d $i)_$(basename $f); done; done; . /home/user/film/venv/bin/activate; python $(dirname $0)/grid.py $D/all $O $C $WI; [ -n "$KEEP" ] && mkdir -p $KEEP && cp $D/all/*.png $KEEP/; rm -rf $D
