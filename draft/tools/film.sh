#!/bin/bash
# film.sh <out folder> <width> <height> : plays film.tscn and keeps the pictures.  AT, FROM, TO, FPS, SCALE as in film.gd.  Stops at the first error in a script.
export VK_ICD_FILENAMES=/usr/share/vulkan/icd.d/lvp_icd.json OUT=$1; mkdir -p $1
export HOME=/home/user/film/home XDG_DATA_HOME=/home/user/film/home XDG_CONFIG_HOME=/home/user/film/home
L=$(mktemp); timeout ${LIMIT:-100} xvfb-run -a -s "-screen 0 ${2}x${3}x24" /home/user/film/godot/bin/Godot_v4.7.2-stable_linux.x86_64 --audio-driver Dummy --rendering-method forward_plus --resolution ${2}x${3} --path /home/user/Game-and-Game/draft/game ${SCENE:-res://film.tscn} > $L 2>&1 &
P=$!
while kill -0 $P 2>/dev/null; do sleep .3; if grep -q "SCRIPT ERROR\|SHADER ERROR" $L; then sleep .5; pkill -TERM -P $(pgrep -P $P | head -1) 2>/dev/null; kill $P 2>/dev/null; break; fi; done
if grep -q "SCRIPT ERROR\|SHADER ERROR" $L; then grep -E -A3 "SCRIPT ERROR|SHADER ERROR|^E +[0-9]+->" $L | head -14; else grep -vE "^$|Vulkan 1|Godot Engine|V-Sync|set_use_vsync|godot-cpu|PagedAlloc|Leaked inst|~Dependency|never freed|~ShaderRD" $L | head -${LINES_:-8}; fi; rm -f $L
