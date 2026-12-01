set -x
P=com.bawazirquran.app
mkdir -p shots
adb root; sleep 3
adb shell wm size 1080x2340; adb shell wm density 440; sleep 2
( for i in $(seq 1 400); do adb emu geo fix 31.3260 30.0890 >/dev/null 2>&1; sleep 3; done ) &
GEO=$!
KEYS="quran"
setpref() { # $1 key $2 value
  adb shell am force-stop $P
  F=/data/data/$P/shared_prefs/badr.xml
  adb shell "[ -f $F ] || echo '<?xml version=\"1.0\" encoding=\"utf-8\" standalone=\"yes\" ?><map></map>' > $F"
  adb shell "sed -i 's#<string name=\"$1\">[^<]*</string>##; s#</map>#<string name=\"$1\">$2</string></map>#' $F"
}
setlong() { adb shell "sed -i 's#<long name=\"$1\" value=\"[^\"]*\" />##; s#</map>#<long name=\"$1\" value=\"$2\" /></map>#' /data/data/$P/shared_prefs/badr.xml"; }
perms() { for perm in ACCESS_FINE_LOCATION ACCESS_COARSE_LOCATION POST_NOTIFICATIONS ACTIVITY_RECOGNITION; do adb shell pm grant $P android.permission.$perm || true; done; }
tapText() {
  timeout 30 adb shell uiautomator dump /sdcard/ui.xml >/dev/null 2>&1; timeout 30 adb pull /sdcard/ui.xml /tmp/ui.xml >/dev/null 2>&1
  B=$(python3 - "$1" <<'PY'
import re,sys
try: x=open('/tmp/ui.xml',encoding='utf-8').read()
except Exception: x=''
for m in re.finditer(r'<node [^>]*>', x):
    n=m.group(0)
    if sys.argv[1] in n:
        b=re.search(r'bounds="\[(\d+),(\d+)\]\[(\d+),(\d+)\]"',n)
        if b:
            a=list(map(int,b.groups())); print((a[0]+a[2])//2,(a[1]+a[3])//2); break
PY
)
  echo "tap $1 -> $B"; [ -n "$B" ] && adb shell input tap $B
}

rec() { # $1 name, $2 seconds: record the screen in the background
  adb shell rm -f /sdcard/$1.mp4
  adb shell screenrecord --time-limit $2 --bit-rate 5000000 --size 720x1560 /sdcard/$1.mp4 &
  RECPID=$!; sleep 1
}
endrec() { sleep 2; adb shell pkill -INT screenrecord 2>/dev/null; wait $RECPID 2>/dev/null; sleep 2; adb pull /sdcard/$1.mp4 shots/$1.mp4 >/dev/null 2>&1; }
up() { adb shell input swipe 540 1500 540 700 600; sleep ${1:-1.5}; }
down() { adb shell input swipe 540 700 540 1500 600; sleep ${1:-1.5}; }
snap() { timeout 30 adb exec-out screencap -p > "shots/t_$1.png"; }
playing() { local pid=$(adb shell pidof $P | tr -d "\r"); [ -z "$pid" ] && { echo "0 (app closed)"; return; }; echo "$(adb shell dumpsys audio | grep -E "u/pid:[0-9]+/$pid " | grep -c "state:started")"; }


up() { adb shell input swipe 540 1500 540 700 600; sleep ${1:-1.5}; }
snap() { timeout 30 adb exec-out screencap -p > "shots/b_$1.png"; }

setup() {
  adb uninstall $P >/dev/null 2>&1; adb install -r $1 > shots/install_$2.txt 2>&1; perms
  adb shell am start -W -n $P/.MainActivity > /dev/null; sleep 20
  setpref onboarded 1; setpref lang ar; setlong lat 4629159534621622691; setlong lng 4629503834813135166
  U=$(adb shell stat -c %u /data/data/$P | tr -d "\r"); adb shell "mkdir -p /data/data/$P/no_backup && touch /data/data/$P/no_backup/onboarded && chown -R $U:$U /data/data/$P/no_backup && restorecon -R /data/data/$P/no_backup"
}
go() { adb shell am force-stop $P; timeout 40 adb shell am start -W -n $P/.MainActivity --ez shot true --es open "$1" > /dev/null; sleep ${2:-14}; }
setjson() { # $1 key $2 json
  adb shell am force-stop $P
  adb pull /data/data/$P/shared_prefs/badr.xml /tmp/b.xml >/dev/null 2>&1
  python3 - "$1" "$2" <<'PY'
import sys,xml.etree.ElementTree as E
t=E.parse('/tmp/b.xml'); r=t.getroot()
for e in list(r):
    if e.get('name')==sys.argv[1]: r.remove(e)
s=E.SubElement(r,'string',name=sys.argv[1]); s.text=sys.argv[2]
t.write('/tmp/b.xml',encoding='utf-8',xml_declaration=True)
PY
  adb push /tmp/b.xml /data/data/$P/shared_prefs/badr.xml >/dev/null
  U=$(adb shell stat -c %u /data/data/$P | tr -d "\r"); adb shell "chown $U:$U /data/data/$P/shared_prefs/badr.xml; restorecon /data/data/$P/shared_prefs/badr.xml"
}

kill $GEO 2>/dev/null
# maker: the user's designs, made by themselves; time per part, and every error
mk() { # $1 name $2 "surah|from|to|tpl|anim|reciter" $3 open (makervideo/makerimage) $4 max seconds
  adb logcat -c
  adb shell am force-stop $P
  timeout 40 adb shell "am start -W -n $P/.MainActivity --ez shot true --es open $3 --es mk '$2'" > /dev/null
  local t=0; while [ $t -lt $4 ]; do sleep 10; t=$((t+10))
    [ $t -eq 30 ] && snap "mk_$1_30s"; [ $t -eq 120 ] && snap "mk_$1_120s"
    adb logcat -d -s BZMK | grep -qE "video done|video failed" && break
    [ "$3" = makerimage ] && [ $t -ge 40 ] && break
  done
  snap "mk_$1_end"
  # the video itself: frames at 3 s and 10 s, its length and size (ffmpeg on the runner)
  if [ "$3" = makervideo ]; then
    V=$(adb shell "ls -t /data/data/$P/cache/maker-out/*.mp4 2>/dev/null | head -1" | tr -d '\r')
    if [ -n "$V" ]; then adb pull "$V" /tmp/mk.mp4 >/dev/null 2>&1
      ffprobe -v error -show_entries format=duration:stream=codec_name,width,height,nb_frames,r_frame_rate -of compact /tmp/mk.mp4 >> shots/maker.txt 2>&1
      ffmpeg -v error -y -ss 3 -i /tmp/mk.mp4 -frames:v 1 -vf scale=540:-1 "shots/b_mkv_$1_3s.png" 2>> shots/maker.txt
      ffmpeg -v error -y -ss 10 -i /tmp/mk.mp4 -frames:v 1 -vf scale=540:-1 "shots/b_mkv_$1_10s.png" 2>> shots/maker.txt
      rm -f /tmp/mk.mp4; fi
  fi
  echo "===== $1 ($2) after ${t}s" >> shots/maker.txt
  adb logcat -d -s BZMK:* AndroidRuntime:E | tr -d '\r' | grep -vE "^-----" | tail -40 >> shots/maker.txt
  echo "-- app log" >> shots/maker.txt
  PID=$(adb shell pidof $P | tr -d '\r'); [ -n "$PID" ] && adb logcat -d --pid=$PID | tr -d '\r' | grep -E " [EW] " | grep -v cr_VideoCapture | tail -15 | cut -c1-240 >> shots/maker.txt
}
which ffmpeg >/dev/null || (sudo apt-get update -qq && sudo apt-get install -y -qq ffmpeg >/dev/null 2>&1)
setup new.apk new
echo "== $(adb shell dumpsys package $P | grep -m1 versionName | tr -d '\r')" >> shots/maker.txt
mk nisa82_yasser "4|82|82|night|fade|ياسر" makervideo 300
mk nur_emerald_img "24|35|36|emerald|fade|بدر التركي" makerimage 60
dump() { timeout 30 adb shell uiautomator dump /sdcard/ui.xml >/dev/null 2>&1; timeout 30 adb pull /sdcard/ui.xml shots/$1.xml >/dev/null 2>&1; cp shots/$1.xml /tmp/ui.xml 2>/dev/null; }
center() { python3 - "$1" "$2" <<'PY2'
import re,sys
x=open(sys.argv[1],encoding='utf-8').read()
for m in re.finditer(r'<node [^>]*>', x):
    n=m.group(0)
    if re.search(sys.argv[2], n):
        b=re.search(r'bounds="\[(\d+),(\d+)\]\[(\d+),(\d+)\]"',n)
        if b:
            a=list(map(int,b.groups())); print((a[0]+a[2])//2,(a[1]+a[3])//2); break
PY2
}
go home 25; snap home
for k in recitations watch player kahf readtrack prayer adhkar community heldsheet drawer widgets whatsnew friday fadail quranSearch search reciter "#theme" "#prayer" "#qibla" wird makerimage clip "mushafplay/track-mx0vrwsia5f4" "watchplay/480:0"; do
  go "$k" 16; n=$(echo "$k" | tr -c 'a-zA-Z0-9' '_'); snap "s_$n"
  if ! adb shell pidof $P >/dev/null; then echo "$k DIED" >> shots/runs.txt; else echo "$k ok" >> shots/runs.txt; fi
done
setpref theme silver
go community 16; snap s_community_silver
go recitations 16; snap s_recs_silver
timeout 60 adb logcat -d '*:E' | grep -i "bawazir\|AndroidRuntime\|FATAL" | tail -60 > shots/errors.txt 2>&1 || true
timeout 60 adb logcat -d -b crash > shots/crash.txt 2>&1 || true
