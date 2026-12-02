#!/bin/bash
mkdir -p out; : > out/probe.txt
UA="Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/124 Safari/537.36"
H=(-A "$UA" -H "Accept: application/json" -H "Referer: https://aloula.sba.sa/" -H "Origin: https://aloula.sba.sa")
u=$(curl -s -m 20 "${H[@]}" https://aloula.faulio.com/api/v1.1/channels/7/player | python3 -c "import json,sys;print(json.load(sys.stdin)['streams']['hls'])")
echo "master $u" | cut -c1-120 >> out/probe.txt
base=${u%/*}
m=$(curl -s -m 20 -A "$UA" "$u" | grep -v "^#" | head -1)
echo "media $m" | cut -c1-120 >> out/probe.txt
curl -s -m 20 -A "$UA" "$base/$m" -o out/media.m3u8
head -12 out/media.m3u8 >> out/probe.txt
echo "segments: $(grep -c EXTINF out/media.m3u8)" >> out/probe.txt
python3 - >> out/probe.txt <<'PY'
import re
s=open('out/media.m3u8').read()
d=sum(float(x) for x in re.findall(r'#EXTINF:([\d.]+)',s))
print('total seconds', d, 'hours', round(d/3600,2))
pdt=re.findall(r'#EXT-X-PROGRAM-DATE-TIME:(\S+)',s); print('first pdt', pdt[:1], 'last', pdt[-1:])
PY
# the non-DVR name too
curl -s -m 20 -A "$UA" "${u/playlist_dvr/playlist}" | grep -E "RESOLUTION" | head -3 >> out/probe.txt
cat out/probe.txt
