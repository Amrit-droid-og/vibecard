#!/usr/bin/env bash
# Renders the three ad files and the README demo loop from the real card prepared by
# scripts/video-prepare.ts. Silent: no audio track is written.
set -euo pipefail
cd "$(dirname "$0")"
OUT=../public/video
mkdir -p "$OUT" out ../docs/images
for spec in "Ad16x9 vibecard-16x9" "Ad1x1 vibecard-1x1" "Ad9x16 vibecard-9x16"; do
  set -- $spec
  npx remotion render src/index.ts "$1" "$OUT/$2.mp4" --codec=h264 --crf=26 --muted --pixel-format=yuv420p --log=error
done
# README loop: render frames to an MP4, then a two-pass palette GIF at 15 fps, 800px wide.
npx remotion render src/index.ts DemoLoop out/demo.mp4 --codec=h264 --crf=16 --muted --log=error
ffmpeg -y -loglevel error -i out/demo.mp4 -vf "fps=15,scale=800:-1:flags=lanczos,palettegen=max_colors=128:stats_mode=diff" out/palette.png
ffmpeg -y -loglevel error -i out/demo.mp4 -i out/palette.png -lavfi "fps=15,scale=800:-1:flags=lanczos[x];[x][1:v]paletteuse=dither=bayer:bayer_scale=4:diff_mode=rectangle" -loop 0 ../docs/images/demo.gif
ls -la "$OUT" ../docs/images/demo.gif
