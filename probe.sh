#!/bin/bash
mkdir -p out; : > out/probe.txt
UA="Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/124 Safari/537.36"
H=(-A "$UA" -H "Accept: application/json" -H "Referer: https://aloula.sba.sa/" -H "Origin: https://aloula.sba.sa")
for id in 7 6; do
 for p in "v1.1/channels/$id/player" "v1.1/channels/$id/player/live" "v1/channels/$id/player"; do
  c=$(curl -s -m 20 "${H[@]}" -o /tmp/e.json -w "%{http_code}" "https://aloula.faulio.com/api/$p")
  echo "== $c $p" >> out/probe.txt; head -c 2500 /tmp/e.json | tr -d '\n' >> out/probe.txt; echo >> out/probe.txt
  grep -oE "https?:[^\"]+\.(m3u8|mpd)[^\"]*" /tmp/e.json | sed 's#\\/#/#g' | sort -u > /tmp/u$id.txt
  cat /tmp/u$id.txt >> out/probe.txt
 done
 u=$(grep m3u8 /tmp/u$id.txt | head -1)
 if [ -n "$u" ]; then
   echo "== master $id" >> out/probe.txt
   curl -s -m 20 -A "$UA" -H "Referer: https://aloula.sba.sa/" "$u" | head -30 >> out/probe.txt
   timeout 60 ffprobe -v error -user_agent "$UA" -headers "Referer: https://aloula.sba.sa/" -show_entries stream=width,height -of csv=p=0 "$u" >> out/probe.txt 2>&1
   timeout 60 ffmpeg -loglevel error -y -user_agent "$UA" -headers "Referer: https://aloula.sba.sa/" -i "$u" -map 0:v:0 -frames:v 1 -q:v 2 out/hd$id.jpg >> out/probe.txt 2>&1
   timeout 60 ffmpeg -loglevel error -y -user_agent "$UA" -headers "Referer: https://aloula.sba.sa/" -i "$u" -map 0:v:0 -map 0:a:0? -t 15 -c copy out/rec$id.ts >> out/probe.txt 2>&1
   ls -la out/rec$id.ts >> out/probe.txt 2>&1; ffprobe -v error -show_entries stream=codec_type,width,height -of csv=p=0 out/rec$id.ts >> out/probe.txt 2>&1
 fi
done
cat out/probe.txt
