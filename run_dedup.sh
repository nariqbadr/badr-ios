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

# ===== a prayer's alert that already came, then a small move (its time a few minutes later): does it come twice?
alarms() { # $1 file: the app's alarms (time ms, index)
  adb shell dumpsys alarm > /tmp/al.txt
  python3 - <<'PY' > "$1"
import re
x=open('/tmp/al.txt',encoding='utf-8',errors='ignore').read()
out=[]
for m in re.finditer(r'origWhen (\d+)[^\n]*com\.bawazirquran\.app[^\n]*\n\s*tag=\*walarm\*:bz\.alarm\.(\d+)', x):
    out.append((int(m.group(1)), int(m.group(2))))
for w,i in sorted(out): print(w,i)
PY
}
notes() { adb shell dumpsys notification --noredact | tr -d '\r' | grep -E "android.title=" | grep -v "null" ; }
setclock() { adb shell date @$1 >/dev/null 2>&1 || adb shell date -u $(date -u -d @$1 +%m%d%H%M%Y.%S); echo "clock: $(adb shell date)"; }
lngbits() { python3 -c "import struct,sys;print(struct.unpack('<q',struct.pack('<d',$1))[0])"; }
dedup() { # $1 apk $2 tag $3 the new longitude
  local O=shots/dedup_$2.txt; : > $O
  setup $1 $2
  adb shell settings put global auto_time 0
  adb shell appops set $P SCHEDULE_EXACT_ALARM allow; echo "exact alarms: $(adb shell appops get $P SCHEDULE_EXACT_ALARM | tr -d '\r')" >> $O
  adb shell am force-stop $P; setlong lat $(lngbits 30.0784); setlong lon $(lngbits 31.3016)
  setpref placeBy manual
  go "" 20; adb shell am start -a android.intent.action.MAIN -c android.intent.category.HOME >/dev/null; sleep 3
  alarms /tmp/a1.txt; [ -s /tmp/a1.txt ] || { echo "(none yet: opened again)" >> $O; go "" 40; adb shell am start -a android.intent.action.MAIN -c android.intent.category.HOME >/dev/null; sleep 5; alarms /tmp/a1.txt; }
  echo "== alarms at the first place (ms, index)" >> $O; cat /tmp/a1.txt >> $O
  T1=$(head -1 /tmp/a1.txt | cut -d' ' -f1); [ -z "$T1" ] && { echo "no alarms" >> $O; adb shell dumpsys alarm | grep -B2 -A3 bawazir | head -60 >> $O; return; }
  echo "first alert at $(date -u -d @$((T1/1000)))" >> $O
  setclock $((T1/1000 - 15)) >> $O; sleep 50
  echo "== notifications after it came" >> $O; notes >> $O
  snap "dedup_$2_1"
  # the move: half a degree west (the times about two minutes later), and the app opened
  adb shell am force-stop $P; setlong lon $(lngbits $3)
  echo "== the place now: $(adb shell cat /data/data/$P/shared_prefs/badr.xml | tr -d '\r' | grep -oE '<(long|string) name="(lat|lon|placeBy)"[^/]*/?>[^<]*' | tr '\n' ' ')" >> $O
  go "" 20; adb shell am start -a android.intent.action.MAIN -c android.intent.category.HOME >/dev/null; sleep 3
  alarms /tmp/a2.txt; echo "== alarms after the move" >> $O; cat /tmp/a2.txt >> $O
  python3 - $T1 /tmp/a2.txt /tmp/a1.txt >> $O <<'PY'
import sys
t1=int(sys.argv[1]); a=[int(l.split()[0]) for l in open(sys.argv[2]) if l.strip()]
b=[int(l.split()[0]) for l in open(sys.argv[3]) if l.strip()]
print("times moved by (s):", sorted(set(round((x-y)/1000) for x,y in zip(a,b[1:]))))
near=[w for w in a if t1 < w <= t1+40*60000]
print("alerts in the 40 min after the one that came:", [ (w-t1)//1000 for w in near ], "s later")
PY
  # let the next few minutes pass: what comes
  adb logcat -c
  setclock $((T1/1000 + ${4:-5}*60)) >> $O; sleep 60
  adb logcat -d | tr -d '\r' | grep -iE "AdhanService|AdhanReceiver|bz\.alarm|FGS: Disallowed|not allowed" | tail -6 >> $O
  echo "== notifications ${4:-5} minutes later" >> $O; notes >> $O
  adb shell cmd statusbar expand-notifications; sleep 3; snap "dedup_$2_shade"; adb shell cmd statusbar collapse
}
dedup new.apk small 30.8016 5
dedup new.apk trip 27.3016 18
echo finished > shots/dedup_done.txt
