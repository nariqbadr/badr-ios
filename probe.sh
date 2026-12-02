#!/bin/bash
mkdir -p out; : > out/probe.txt
U=(
http://m.live.net.sa:1935/live/quran/playlist.m3u8
http://m.live.net.sa:1935/live/quran/chunklist.m3u8
http://m.live.net.sa:1935/live/sunnah/playlist.m3u8
http://m.live.net.sa:1935/live/sunnah/chunklist.m3u8
https://m.live.net.sa:1935/live/quran/playlist.m3u8
)
i=0
for u in "${U[@]}"; do i=$((i+1))
  curl -s -m 15 -A "Mozilla/5.0" -o /tmp/p.m3u8 "$u"
  echo "== $i $u" >> out/probe.txt; head -c 400 /tmp/p.m3u8 >> out/probe.txt; echo >> out/probe.txt
  timeout 40 ffprobe -v error -select_streams v:0 -show_entries stream=width,height,codec_name -of csv=p=0 "$u" >> out/probe.txt 2>&1
  timeout 40 ffmpeg -loglevel error -y -i "$u" -frames:v 1 -q:v 2 out/f$i.jpg >> out/probe.txt 2>&1
done
cat out/probe.txt
