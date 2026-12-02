#!/bin/bash
mkdir -p out; : > out/probe.txt
U=(
https://live.kwikmotion.com/sbrksaquranlive/srpksaquran/playlist.m3u8
https://live.kwikmotion.com/sbrksaquranlive/srpksaquran.smil/playlist.m3u8
https://live.kwikmotion.com/ksaquranlive/ksaquran.smil/playlist.m3u8
https://live.kwikmotion.com/ksaquranlive/ksaquran/playlist.m3u8
https://live.kwikmotion.com/sbrksaquranlive/srpksaquranlive/playlist.m3u8
https://live.kwikmotion.com/sbrksasunnahlive/srpksasunnah/playlist.m3u8
https://live.kwikmotion.com/sbrksasunnahlive/srpksasunnah.smil/playlist.m3u8
https://live.kwikmotion.com/ksasunnahlive/ksasunnah.smil/playlist.m3u8
https://cdn-globecast.akamaized.net/live/eds/saudi_quran/hls_roku/index.m3u8
https://cdn-globecast.akamaized.net/live/eds/saudi_quran/hls_ott/index.m3u8
https://cdn-globecast.akamaized.net/live/eds/saudi_quran/hls_fhd/index.m3u8
https://cdn-globecast.akamaized.net/live/eds/saudi_quran/hls_hd/index.m3u8
https://cdn-globecast.akamaized.net/live/eds/saudi_quran/hls/index.m3u8
https://cdn-globecast.akamaized.net/live/eds/saudi_sunnah/hls_roku/index.m3u8
)
for u in "${U[@]}"; do
  c=$(curl -s -m 15 -A "Mozilla/5.0" -o /tmp/p.m3u8 -w "%{http_code}" "$u")
  echo "== $c $u" >> out/probe.txt
  if [ "$c" = 200 ]; then grep -E "RESOLUTION|BANDWIDTH" /tmp/p.m3u8 | head -8 >> out/probe.txt; fi
done
# the official platform's live page: any stream address in it
for p in https://www.aloula.sa/live/quran https://www.aloula.sa/ar/live/quran https://aloula.sa/live/sunnah https://www.aloula.sa/; do
  c=$(curl -s -m 20 -A "Mozilla/5.0" -o /tmp/a.html -w "%{http_code}" "$p"); echo "== page $c $p" >> out/probe.txt
  grep -oE "https?://[^\"' ]+\.m3u8[^\"' ]*" /tmp/a.html | sort -u | head -10 >> out/probe.txt
  grep -oE "https?://[^\"' ]*(kwik|akamai|live)[^\"' ]*" /tmp/a.html | sort -u | head -10 >> out/probe.txt
done
# YouTube with other player clients (sometimes not asked to sign in)
pip install -q yt-dlp >/dev/null 2>&1
for cl in android ios tv_embedded mweb web_safari; do
  echo "== yt-dlp $cl" >> out/probe.txt
  timeout 60 yt-dlp --extractor-args "youtube:player_client=$cl" -F "https://www.youtube.com/watch?v=eC4LfEVxvKg" 2>&1 | grep -E "x1080|x720|ERROR|Sign in" | head -4 >> out/probe.txt
done
cat out/probe.txt
