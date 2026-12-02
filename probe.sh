#!/bin/bash
mkdir -p out; : > out/probe.txt
UA="Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/124 Safari/537.36"
curl -s -m 20 -A "$UA" -o out/page.html https://aloula.sba.sa/ar/live/quran
grep -oE "https?://aloula[^\"' ]*faulio[^\"' <]*" out/page.html | sort -u | head >> out/probe.txt
grep -oE "<script[^>]+src=\"[^\"]+\"" out/page.html | head -20 >> out/probe.txt
for s in $(grep -oE "src=\"[^\"]+\.js[^\"]*\"" out/page.html | cut -d'"' -f2 | head -15); do
  case "$s" in http*) u=$s;; //*) u=https:$s;; *) u=https://aloula.sba.sa$s;; esac
  curl -s -m 20 -A "$UA" "$u" -o /tmp/s.js
  echo "== js $u $(wc -c </tmp/s.js)" >> out/probe.txt
  grep -oE "api/v1/[a-zA-Z0-9_/{}\.\-]{2,60}" /tmp/s.js | sort -u | head -40 >> out/probe.txt
  grep -oE "(m3u8|playlist|stream_url|streamUrl|hls_url|live_url)[^,;]{0,80}" /tmp/s.js | sort -u | head -10 >> out/probe.txt
done
B=https://aloula.faulio.com/api/v1
for e in channels channel/quran channels/quran live live/quran channels?type=live "channel?slug=quran" config settings; do
  c=$(curl -s -m 20 -A "$UA" -H "Accept: application/json" -H "Referer: https://aloula.sba.sa/" -H "Origin: https://aloula.sba.sa" -o /tmp/e.json -w "%{http_code}" "$B/$e")
  echo "== api $c $B/$e" >> out/probe.txt; head -c 1500 /tmp/e.json >> out/probe.txt; echo >> out/probe.txt
  grep -oE "https?://[^\"]+\.m3u8[^\"]*" /tmp/e.json | sort -u | head -10 >> out/probe.txt
done
cat out/probe.txt
