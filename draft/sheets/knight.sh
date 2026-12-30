#!/bin/bash
# knight.sh <pictures>: builds the knight and takes the pictures named, for instance b_front b_hero b_back b_side, or g_sword g_shield g_belt g_arm g_helmet g_man
# before the first time: python tabard.py; python knight.py; MAN=1 python human.py; python man.py. After it: python sheet_knight.py <out.png>
D=$(cd "$(dirname "$0")" && pwd); cd /home/user/film; . venv/bin/activate; (python $D/knight_views.py & python $D/knight_lists.py & wait) 2>&1 | tail -6
for n in "$@"; do rm -f shots/$n.png; timeout 60 $D/studio.sh /home/user/film/lists/$n.json 2>&1 | grep -v "godot-cpu\|^$" | head -5 & done; wait
