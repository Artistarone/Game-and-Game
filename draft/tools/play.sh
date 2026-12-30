#!/bin/bash
# play.sh : the playable scene without pictures, as fast as it goes. env: ROBOT TO LOG
export HOME=/home/user/film/home XDG_DATA_HOME=/home/user/film/home XDG_CONFIG_HOME=/home/user/film/home LOG=1 ROBOT=${ROBOT:-1}
L=$(mktemp); timeout ${LIMIT:-60} /home/user/film/godot/bin/Godot_v4.7.2-stable_linux.x86_64 --headless --audio-driver Dummy --path /home/user/Game-and-Game/draft/game res://play.tscn > $L 2>&1 &
P=$!
while kill -0 $P 2>/dev/null; do sleep .2; if grep -q "SCRIPT ERROR\|Parse Error" $L; then sleep .3; kill $P 2>/dev/null; pkill -TERM -P $P 2>/dev/null; break; fi; done
if grep -q "SCRIPT ERROR" $L; then grep -v "SCRIPT\|res://\|backtrace\|^$\|Godot Engine" $L | head -${LINES_:-60}; grep -E -A5 "SCRIPT ERROR" $L | grep -v "^--\|Compile Error" | head -${ERR:-10}; else grep -vE "^$|Godot Engine|leaked|_free_rids|at: |godot-cpu" $L | head -${LINES_:-60}; fi; rm -f $L
