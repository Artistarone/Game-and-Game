#!/bin/bash
# both.sh out.png cols a.json b.json ... : takes the pictures of several lists at the same time and lays them side by side
out=$1; cols=$2; shift 2
for j in "$@"; do /home/user/film/studio.sh $j & done; wait
fs=$(python3 -c "
import json,sys
for a in sys.argv[1:]:
    j=json.load(open(a)); print(' '.join(j['out']+'/'+s['name']+'.png' for s in j['shots']))" "$@")
/home/user/film/venv/bin/python /home/user/film/sheet.py $out $cols $fs
