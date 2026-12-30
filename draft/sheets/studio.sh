#!/bin/bash
# studio.sh <json>
export VK_ICD_FILENAMES=/usr/share/vulkan/icd.d/lvp_icd.json
export STUDIO=$1
export HOME=/home/user/film/home XDG_DATA_HOME=/home/user/film/home XDG_CONFIG_HOME=/home/user/film/home; mkdir -p $HOME
timeout ${2:-110} xvfb-run -a -s "-screen 0 800x600x24" /home/user/film/godot/bin/Godot_v4.7.2-stable_linux.x86_64 --audio-driver Dummy --rendering-method forward_plus --path /home/user/Game-and-Game/draft/game res://studio.tscn 2>&1 | grep -vE "^$|Vulkan 1|Godot Engine|V-Sync|set_use_vsync"
