#!/bin/bash
# listen.sh <seconds> <out.wav> : what is heard while the robot plays, in real time, without pictures
export HOME=/home/user/film/home XDG_DATA_HOME=/home/user/film/home XDG_CONFIG_HOME=/home/user/film/home LOG=1 ROBOT=${ROBOT:-1} RECORD=$2 TO=$1
L=$(mktemp); timeout $(($1+15)) /home/user/film/godot/bin/Godot_v4.7.2-stable_linux.x86_64 --headless --audio-driver Dummy --max-fps 60 --path /home/user/Game-and-Game/draft/game ${SCENE:-res://play.tscn} > $L 2>&1
grep -E "^[0-9.]+  |SCRIPT ERROR" $L | head -${LINES_:-30}; . /home/user/film/venv/bin/activate; python /tmp/k/w/ear.py $2 ${2%.wav}.png; ffmpeg -hide_banner -nostats -i $2 -filter_complex "ebur128=peak=true" -f null - 2>&1 | tail -14 | grep -E "I:|LRA:|Peak:"; ffmpeg -hide_banner -nostats -i $2 -filter_complex "ebur128" -f null - 2>&1 | grep -o "t: [0-9.]* .*M: *[-0-9.]*" | awk 'NR%15==0{print $2, $NF}' | tr '\n' ';'; rm -f $L
