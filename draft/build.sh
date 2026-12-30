#!/bin/bash
# build.sh <out folder> [windows|linux]: packs the draft into one program.  Needs Godot 4.7.2 and its export templates (GODOT=<path of the engine>).
# The engine converts what it knows (models, sounds) when it packs; a copy of the project with .bin behind those names keeps them as they are (raw.gd).
set -e
G=${GODOT:-/home/user/film/godot/bin/Godot_v4.7.2-stable_linux.x86_64}; P="$(cd "$(dirname "$0")/game" && pwd)"; O=$1; K=${2:-windows}; mkdir -p "$O"; S=$(mktemp -d)
for f in "$P"/*.gd "$P"/*.gd.uid "$P"/*.tscn "$P"/project.godot "$P"/export_presets.cfg "$P"/icon.*; do case "$(basename "$f")" in studio.*|film.*) ;; *) cp "$f" "$S/";; esac; done; cp -r "$P/shaders" "$S/"
for d in models land sound; do mkdir "$S/$d"; for f in "$P/$d"/*; do case "$d/$(basename "$f")" in models/horse*|models/runner*|land/sleeper*) ;; *) cp "$f" "$S/$d/$(basename "$f").bin";; esac; done; done
"$G" --headless --import --path "$S" > "$S/../import.log" 2>&1 || true
if [ "$K" = windows ]; then N=Windows; E=GameAndGame.exe; else N=Linux; E=GameAndGame.x86_64; fi
"$G" --headless --path "$S" --export-release $N "$O/$E" 2>&1 | grep -E "ERROR|WARNING|rror:" | grep -v "RID\|leaked" | head -12 || true
rm -rf "$S"; ls -la "$O"
