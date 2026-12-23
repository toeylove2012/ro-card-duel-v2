#!/bin/sh
# A clip for a golden card: AV1 (almost every browser) + H.264 (older iPhones) + a sharp first picture, about 250-400 KB per version for 10 s.
# usage: tools/make_golden_film.sh clip.mp4 name [crop as ffmpeg w:h:x:y, 440:404 shape] [first frame] [last frame]
#   e.g. tools/make_golden_film.sh 6731.mp4 card_art_baphomet 784:720:122:0 3 239     then add the card to FILMS in classic/cardSkin.js
# The clip should loop by itself: pick first / last frames that look alike. Colours assume a BT.601 source unless IN=bt709 is set.
set -e
OUT="$(dirname "$0")/../apps/web-client/public/assets/anim/$2"; CROP="${3:-iw:ih:0:0}"; A="${4:-0}"; B="${5:-100000}"
VF="trim=start_frame=$A:end_frame=$B,setpts=PTS-STARTPTS,crop=$CROP,scale=440:404:flags=lanczos:in_color_matrix=${IN:-smpte170m}:out_color_matrix=bt709:out_range=tv,format=yuv420p"
TAG="-an -map_metadata -1 -colorspace bt709 -color_primaries bt709 -color_trc bt709 -color_range tv"
ffmpeg -v error -y -i "$1" -vf "$VF" $TAG -c:v libsvtav1 -preset 4 -crf 38 -g 240 "$OUT.webm"
ffmpeg -v error -y -i "$1" -vf "$VF" $TAG -c:v libx264 -preset veryslow -crf 26 -tune animation -movflags +faststart "$OUT.mp4"
ffmpeg -v error -y -i "$1" -vf "$VF" -frames:v 1 -c:v libwebp -quality 88 "$OUT.webp"
ls -l "$OUT".* | awk '{print $5, $9}'
