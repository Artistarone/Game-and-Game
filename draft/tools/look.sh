#!/bin/bash
# look.sh <out png> <w> <h> <times...> : the robot plays; pictures at the times named, laid side by side (4 processes)
O=$1; W=$2; H=$3; shift 3; D=$(mktemp -d); i=0; declare -a P; for t in "$@"; do k=$((i%4)); P[$k]="${P[$k]:+${P[$k]},}$t"; i=$((i+1)); done
for k in 0 1 2 3; do [ -n "${P[$k]}" ] && ROBOT=${ROBOT:-1} SCENE=res://play.tscn AT=${P[$k]} LIMIT=${LIMIT:-100} LINES_=6 /home/user/film/film.sh $D $W $H | grep -v "RIDs\|_free_rids\|^played\|Compute shader" | sort -u & done; wait
. /home/user/film/venv/bin/activate; python /tmp/k/w/grid.py $D $O ${COLS:-4} ${WIDE:-480}; rm -rf $D
