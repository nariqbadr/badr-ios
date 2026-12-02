#!/bin/bash
mkdir -p out; : > out/probe.txt
UA="Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/124 Safari/537.36"
H=(-A "$UA" -H "Accept: application/json" -H "Referer: https://aloula.sba.sa/" -H "Origin: https://aloula.sba.sa")
curl -s -m 20 "${H[@]}" https://aloula.faulio.com/api/v1/channels -o out/channels.json
python3 - >> out/probe.txt <<'PY'
import json
d=json.load(open('out/channels.json'))
for c in d:
    print(c.get('id'), c.get('url'), c.get('title'))
q=[c for c in d if c.get('url') in ('quran','sunnah')]
for c in q: print(json.dumps(c, ensure_ascii=False)[:3000])
PY
curl -s -m 20 -A "$UA" https://aloula.sba.sa/_nuxt/DOzNar7h.js -o out/main.js
grep -oE "\`[^\`]{0,40}(channel|stream|player|live|playback|token)[^\`]{0,60}\`" out/main.js | sort -u | head -40 >> out/probe.txt
grep -oE "\"/[a-z_/]{2,40}(channel|stream|player|live|playback|token)[a-z_/]{0,40}\"" out/main.js | sort -u | head -40 >> out/probe.txt
cat out/probe.txt
