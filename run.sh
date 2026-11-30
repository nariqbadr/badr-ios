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
setup new.apk new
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
go home 25
kill $GEO 2>/dev/null
echo "tz: $(adb shell getprop persist.sys.timezone) date: $(adb shell date)" >> shots/loc.txt
for c in "cairo 31.2357 30.0444" "jeddah 39.1925 21.4858" "london -0.1276 51.5072" "makkah 39.8262 21.4225"; do
  set -- $c; n=$1
  sleep 125   # the phone's last fix is then over two minutes old: the app asks for a new one, as after a real journey
  for i in 1 2 3 4 5 6; do adb emu geo fix $2 $3 >/dev/null 2>&1; sleep 1; done
  echo "-- the phone's own last fix: $(adb shell dumpsys location | grep -m2 -iE 'last location|Location\[gps' | tr -s ' ' | cut -c1-160 | tr '\n' ' ')" >> shots/loc.txt
  ( for i in $(seq 1 60); do adb emu geo fix $2 $3 >/dev/null 2>&1; sleep 2; done ) & G=$!
  sleep 6
  adb logcat -c
  go locate 35; snap "loc_$n"
  timeout 20 adb logcat -d -s BZLOC >> shots/loc.txt 2>&1
  adb pull /data/data/$P/shared_prefs/badr.xml /tmp/b.xml >/dev/null 2>&1
  echo "== $n (set $3,$2)" >> shots/loc.txt
  grep -oE '<(string|long|float|double)[^>]*name="(lat|lon|place|placeBy|placeCity|placeCountry|placeArea|placeStreet|cc)"[^<]*(</string>|/>)' /tmp/b.xml >> shots/loc.txt
  kill $G 2>/dev/null; wait $G 2>/dev/null
done
# a new install: the first opening (the welcome), then — the welcome done — the second and third: never «ما الجديد»
adb uninstall $P >/dev/null 2>&1; adb install -r new.apk >/dev/null 2>&1; perms
adb shell am start -W -n $P/.MainActivity >/dev/null; sleep 22; snap fresh1
adb shell am force-stop $P; setpref onboarded 1
for k in 2 3; do adb shell am start -W -n $P/.MainActivity >/dev/null; sleep 22; snap fresh$k; adb shell am force-stop $P; sleep 2; done
adb pull /data/data/$P/shared_prefs/badr.xml /tmp/b.xml >/dev/null 2>&1
echo "fresh: $(grep -oE '<string name="(wnInstall|wnSeen|onboarded)">[^<]*</string>' /tmp/b.xml | tr '\n' ' ')" >> shots/loc.txt
# someone who had the app (installed before this round): «ما الجديد» once
adb shell "sed -i 's#<string name=\"wnInstall\">[^<]*</string>##; s#<string name=\"wnSeen\">[^<]*</string>##' /data/data/$P/shared_prefs/badr.xml"
adb shell am start -W -n $P/.MainActivity >/dev/null; sleep 22; snap existing1; adb shell am force-stop $P
timeout 60 adb logcat -d -b crash > shots/crash.txt 2>&1 || true
