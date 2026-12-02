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
go() { adb shell am force-stop $P; timeout 40 adb shell "am start -W -n $P/.MainActivity --ez shot true --es open '$1'" > /dev/null; sleep ${2:-14}; }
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
which ffmpeg >/dev/null || (sudo apt-get update -qq && sudo apt-get install -y -qq ffmpeg >/dev/null 2>&1)
setup new.apk new
log() { echo "$*" >> shots/ux.txt; }
log "== $(adb shell dumpsys package $P | grep -m1 versionName | tr -d '\r')"
lshot() { timeout 30 adb exec-out screencap -p > /tmp/l.png && ffmpeg -v error -y -i /tmp/l.png -vf scale=540:-1 -q:v 5 "shots/$1.jpg"; }
gox() { adb shell am force-stop $P; timeout 40 adb shell "am start -W -n $P/.MainActivity --ez shot true --es open '$1' $3" > /dev/null; sleep ${2:-14}; }
dump() { timeout 30 adb shell uiautomator dump /sdcard/ui.xml >/dev/null 2>&1; timeout 30 adb pull /sdcard/ui.xml /tmp/ui.xml >/dev/null 2>&1; }
has() { dump; grep -c "$1" /tmp/ui.xml; }
# 2.10.161: the real sky + weather on the home card (each sky, with a weather), the prayer widget's sky, tajweed again
adb logcat -c; adb logcat -b crash -c
setpref lang ar
for sw in "dawn 0,14" "sunrise 0,15" "day_clear 0,24" "day_cloudy 3,19" "afternoon 1,21" "sunset 0,18" "dusk 0,16" "night_clear 0,15" "night_clouds 2,16" "night_overcast 3,14" "rain 61,14" "rain_night 63,13" "fog 45,12"; do
  set -- $sw; gox home 18 "--es sky $1 --es wx $2"; up 1; up 2; lshot "S-ar-$1"
done
gox home 18 "--es sky night_clear"; up 1; up 2; lshot "S-ar-night_clear-nowx"
setpref lang en
for sw in "afternoon 1,21" "night_clouds 2,16"; do set -- $sw; gox home 18 "--es sky $1 --es wx $2"; up 1; up 2; lshot "S-en-$1"; done
setpref lang ar
# the widgets as drawn (the prayer widget, small and wide) in two skies
for sw in "night_clear 0,15" "rain 61,14"; do
  set -- $sw; adb shell rm -f /sdcard/Android/data/$P/files/wshot_*.png
  gox wshots 22 "--es sky $1 --es wx $2"; lshot "W-$1"
  adb pull /sdcard/Android/data/$P/files/wshot_0.png shots/W-$1-small.png >/dev/null 2>&1; adb pull /sdcard/Android/data/$P/files/wshot_1.png shots/W-$1-wide.png >/dev/null 2>&1
done
# tajweed (2.10.160) still right, and the prohibited-time sheet
setpref tajweed 1; gox "page/3" 16; lshot "T-ar-p3"; setpref theme marble; gox "page/3" 16; lshot "T-ar-p3-marble"; setpref theme dark
gox home 18 "--es nahy asr --ez nahysheet true"; sleep 2; lshot "N-sheet-ar"
timeout 60 adb logcat -d -b crash > shots/crash.txt 2>&1 || true
timeout 60 adb logcat -d | grep -E "BadrWidget|FATAL" | head -40 > shots/widget-log.txt || true
log "crash lines: $(wc -l < shots/crash.txt)"
