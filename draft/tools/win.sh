#!/bin/bash
# win.sh <seconds> <program.exe> [arguments]: runs a Windows program here, on its own screen, drawn by the processor. Give it variables with E="A=1 B=2"
S=$1; shift
timeout $S xvfb-run -a -s "-screen 0 ${SIZE:-640x360}x24" sh -c 'env -i DISPLAY=$DISPLAY XAUTHORITY=$XAUTHORITY HOME=/home/user/film/home PATH=/usr/bin:/bin WINEPREFIX=/home/user/film/wine WINEDEBUG='"${WINEDEBUG:--all}"' VK_ICD_FILENAMES=/usr/share/vulkan/icd.d/lvp_icd.json WINEDLLOVERRIDES="mscoree,mshtml=" '"$E"' /usr/lib/wine/wine64 "$@"' sh "$@"
