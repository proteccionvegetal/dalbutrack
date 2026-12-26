#!/bin/bash
set -euo pipefail
cd "$(dirname "$0")/aerea-final"
for shot in 1 2 3; do
  test "$(find "anim/$shot" -maxdepth 1 -name '*.jpg' | wc -l)" = 48
  ffmpeg -nostdin -y -hide_banner -loglevel error -framerate 12 -i "anim/$shot/%03d.jpg" -vf "tpad=stop_mode=clone:stop_duration=0.25,minterpolate=fps=24:mi_mode=mci,trim=duration=4,drawtext=fontfile=/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf:text='DALBUBACTER  |  Reconstruccion ilustrativa':fontcolor=white:fontsize=12:box=1:boxcolor=black@0.65:boxborderw=6:x=10:y=h-th-12" -an -t 4 -c:v libx264 -pix_fmt yuv420p -crf 19 -movflags +faststart "anim/shot-$shot.mp4"
done
printf "file 'shot-1.mp4'\nfile 'shot-2.mp4'\nfile 'shot-3.mp4'\n" > anim/shots.txt
ffmpeg -nostdin -y -hide_banner -loglevel error -f concat -safe 0 -i anim/shots.txt -c copy -movflags +faststart DalbuBacter-Recorrido-12s.mp4
ffprobe -v error -select_streams v:0 -show_entries stream=width,height,r_frame_rate,nb_frames:format=duration -of json DalbuBacter-Recorrido-12s.mp4
