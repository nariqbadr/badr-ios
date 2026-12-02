#!/bin/bash
mkdir -p out; : > out/probe.txt
U=(
https://al-ekhbaria-prod-dub.shahid.net/out/v1/9885cab0a3ec4008b53bae57a27ca76b/index.m3u8
https://al-ekhbaria-prod-dub.shahid.net/out/v1/ef87956651694f4ba2ccc16e852dbb95/index.m3u8
https://shd-gcp-live.edgenextcdn.net/live/bitmovin-quran/index.m3u8
)
i=0
for u in "${U[@]}"; do i=$((i+1))
  curl -s -m 15 -A "Mozilla/5.0" -o /tmp/p.m3u8 "$u"
  echo "== $i $u" >> out/probe.txt; head -c 400 /tmp/p.m3u8 >> out/probe.txt; echo >> out/probe.txt
  timeout 40 ffprobe -v error -select_streams v:0 -show_entries stream=width,height,codec_name -of csv=p=0 "$u" >> out/probe.txt 2>&1
  timeout 40 ffmpeg -loglevel error -y -i "$u" -frames:v 1 -q:v 2 out/f$i.jpg >> out/probe.txt 2>&1
done
for p in https://aloula.sba.sa/ar/live/quran https://aloula.sba.sa/en/live/quran https://aloula.sba.sa/ar/live/sunnah; do
  curl -s -m 20 -A "Mozilla/5.0" -o /tmp/a.html -w "== page %{http_code} $p\n" "$p" >> out/probe.txt
  grep -oE "https?://[^\"' ]+\.m3u8[^\"' ]*" /tmp/a.html | sort -u | head -10 >> out/probe.txt
  grep -oE "(shahid|edgenext|kwikmotion|faulio)[^\"' <]{0,160}" /tmp/a.html | sort -u | head -20 >> out/probe.txt
  grep -oE "\"(stream|url|src|hls)[a-zA-Z_]*\":\"[^\"]{10,200}\"" /tmp/a.html | head -20 >> out/probe.txt
done
cat out/probe.txt
