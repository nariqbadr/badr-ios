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
log() { echo "$*" >> shots/features.txt; }
dump() { timeout 30 adb shell uiautomator dump /sdcard/ui.xml >/dev/null 2>&1; timeout 30 adb pull /sdcard/ui.xml /tmp/ui.xml >/dev/null 2>&1; }
center() { python3 - "$1" <<'PY2'
import re,sys
x=open('/tmp/ui.xml',encoding='utf-8').read()
for m in re.finditer(r'<node [^>]*>', x):
    n=m.group(0)
    if re.search(sys.argv[1], n):
        b=re.search(r'bounds="\[(\d+),(\d+)\]\[(\d+),(\d+)\]"',n)
        if b:
            a=list(map(int,b.groups())); print((a[0]+a[2])//2,(a[1]+a[3])//2); break
PY2
}
tapt() { dump; local c=$(center "$1"); if [ -n "$c" ]; then adb shell input tap $c; log "  tap '$1' at $c"; return 0; else log "  NOT FOUND '$1'"; return 1; fi; }
media() { adb shell dumpsys media_session | tr -d '\r' | grep -m1 -oE "state=PlaybackState \{state=[A-Z_]+\([0-9]+\), position=[0-9]+" | sed 's/PlaybackState {//'; }
title() { adb shell dumpsys media_session | tr -d '\r' | grep -m1 -oE "description=[^,]{0,80}"; }
alive() { local t=$(date +%H:%M:%S); if timeout 15 adb shell echo ok >/dev/null 2>&1; then log "   [$t] phone ok, app pid: $(timeout 10 adb shell pidof $P | tr -d '\r')"; else log "   [$t] PHONE NOT ANSWERING"; fi; }
setup new.apk new
log "== $(adb shell dumpsys package $P | grep -m1 versionName | tr -d '\r')"
adb logcat -c
go reciter 15; tapt 'text="تشغيل"' && sleep 10; log "3 reciter play: $(media) | $(title)"; snap f3_reciter_tap; alive
adb shell input keyevent KEYCODE_MEDIA_STOP
go "#theme" 15; tapt 'text="[^"]*فضي[^"]*"' && sleep 3; snap f5_theme; alive; log "5 theme now: $(adb shell cat /data/data/$P/shared_prefs/badr.xml | tr -d '\r' | grep -oE '<string name="theme">[^<]*')"
setpref theme ""
go "#lang" 15; tapt 'text="English"' && sleep 4; snap f6_lang; alive; log "6 language now: $(adb shell cat /data/data/$P/shared_prefs/badr.xml | tr -d '\r' | grep -oE '<string name="lang">[^<]*')"
setpref lang ar
# 7) the live broadcast, 8) a video recitation
go live 25; log "7 live: audio=$(playing) $(media)"; snap f7_live; alive
adb logcat -c; go "watchplay/480:0" 30; log "8 video: $(adb logcat -d -s BZVT:* | tr -d '\r' | grep -vE '^-' | tail -3 | tr '\n' ' ')"; snap f8_watch; alive
# 9) a clip of a video recitation, saved
adb logcat -c; go clipshort 120; snap f9_clip; alive; log "9 clip: $(adb logcat -d | tr -d '\r' | grep -iE 'BZCLIP|clip (done|saved|failed)' | tail -3 | tr '\n' ' ') | movies: $(adb shell 'ls -lt /sdcard/Movies/*/ /sdcard/Movies 2>/dev/null' | tr -d '\r' | grep -m2 -iE 'mp4' | tr '\n' ' ')"
# 10) the community: a post opened, a member's page
go community 18; snap f10_feed
if tapt 'text="[^"]{25,}"'; then sleep 4; snap f10_post; log "10 post opened"; fi
go community 15; if tapt 'text="@[a-z0-9_.]+"'; then sleep 5; snap f10_profile; log "  member page opened"; fi
# 11) searching the Quran, 12) a recitation downloaded for offline
go quranSearch 15; snap f11_search; alive
go player 15; dump; c=$(center 'content-desc="[^"]*(تحميل|تنزيل)[^"]*"'); log "12 download button: ${c:-none}"
if [ -n "$c" ]; then adb shell input tap $c; sleep 30; snap f12_download; log "  files: $(adb shell "find /data/data/$P -size +500k -newer /data/data/$P/shared_prefs/badr.xml 2>/dev/null | head -5" | tr -d '\r' | tr '\n' ' ')"; fi
adb shell input keyevent KEYCODE_MEDIA_STOP
# 13) the adhan at its time: its notice
adb shell "am broadcast -n $P/.prayer.AdhanReceiver --es kind adhan --es key maghrib --es name 'المغرب' --el at $(($(date +%s)*1000))" >/dev/null 2>&1; sleep 8
log "13 adhan notice: $(adb shell dumpsys notification --noredact | tr -d '\r' | grep -oE 'android.title=String \([^)]*\)' | head -3 | tr '\n' ' ')"
adb shell am startservice -n $P/.prayer.AdhanService -a bz.adhan.stop >/dev/null 2>&1; sleep 3
log "  after it stops: $(adb shell dumpsys notification --noredact | tr -d '\r' | grep -oE 'android.title=String \([^)]*\)' | head -3 | tr '\n' ' ')"
# 14) wird, kahf, friday, fadail, widgets, whats new
for k in wird kahf friday fadail widgets about timeline library; do go $k 14; n=$(echo $k | tr -c 'a-z' '_'); snap f14_$n; adb shell pidof $P >/dev/null || log "14 $k DIED"; done
log "== crash buffer: $(timeout 30 adb logcat -d -b crash | wc -l) lines"
timeout 60 adb logcat -d '*:E' | grep -i "AndroidRuntime\|FATAL" | tail -20 > shots/errors.txt 2>&1 || true
timeout 60 adb logcat -d -b crash > shots/crash.txt 2>&1 || true

timeout 120 adb logcat -d > shots/logcat_all.txt 2>&1 || true
