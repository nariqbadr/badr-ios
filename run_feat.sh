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
setup new.apk new
log "== $(adb shell dumpsys package $P | grep -m1 versionName | tr -d '\r')"
# 1) playing: starts, moves on, next, pause, play, and goes on with the app in the background
go player 15; log "1 play: $(media) | $(title)"; sleep 10; log "  10 s later: $(media)"; snap f1_player
adb shell input keyevent KEYCODE_MEDIA_NEXT; sleep 8; log "  next: $(media) | $(title)"
adb shell input keyevent KEYCODE_MEDIA_PAUSE; sleep 3; log "  pause: $(media)"
adb shell input keyevent KEYCODE_MEDIA_PLAY; sleep 5; log "  play: $(media)"
adb shell input keyevent HOME; sleep 12; log "  in the background 12 s: $(media)"
adb shell input keyevent KEYCODE_MEDIA_STOP; sleep 2
# 2) the mushaf with a recitation (its voice follows it)
go "mushafplay/track-mx0vrwsia5f4" 20; log "2 mushaf + recitation: $(media)"; snap f2_mushaf
# 3) a reciter's page, its first recitation tapped
go reciter 15; snap f3_reciter
if tapt 'text="[^"]{6,}" [^>]*clickable="true"' ; then sleep 8; log "3 reciter, first item tapped: $(media)"; snap f3_reciter_tap; fi
# 4) the adhkar counter: three taps
go adhkar 15; snap f4_adhkar_before
dump; c=$(center 'اضغط'); [ -z "$c" ] && c="540 1250"
for k in 1 2 3; do adb shell input tap $c; sleep 0.6; done; sleep 1; snap f4_adhkar_after; dump; log "4 adhkar tapped at $c: $(grep -oE 'text="[0-9٠-٩]+( */ *[0-9٠-٩]+)?"' /tmp/ui.xml | head -4 | tr '\n' ' ')"
# 5) the theme picked by tapping it, 6) the language
go "#theme" 15; tapt 'text="[^"]*فضي[^"]*"' && sleep 3; snap f5_theme; log "5 theme now: $(adb shell cat /data/data/$P/shared_prefs/badr.xml | tr -d '\r' | grep -oE '<string name="theme">[^<]*')"
setpref theme ""
go "#lang" 15; tapt 'text="English"' && sleep 4; snap f6_lang; log "6 language now: $(adb shell cat /data/data/$P/shared_prefs/badr.xml | tr -d '\r' | grep -oE '<string name="lang">[^<]*')"
setpref lang ar
# 7) the live broadcast, 8) a video recitation
go live 25; log "7 live: audio=$(playing) $(media)"; snap f7_live
adb logcat -c; go "watchplay/480:0" 30; log "8 video: $(adb logcat -d -s BZVT:* | tr -d '\r' | grep -vE '^-' | tail -3 | tr '\n' ' ')"; snap f8_watch
# 9) a clip of a video recitation, saved
adb logcat -c; go clipshort 120; snap f9_clip; log "9 clip: $(adb logcat -d | tr -d '\r' | grep -iE 'BZCLIP|clip (done|saved|failed)' | tail -3 | tr '\n' ' ') | movies: $(adb shell 'ls -lt /sdcard/Movies/*/ /sdcard/Movies 2>/dev/null' | tr -d '\r' | grep -m2 -iE 'mp4' | tr '\n' ' ')"
# 10) the community: a post opened, a member's page
go community 18; snap f10_feed
if tapt 'text="[^"]{25,}"'; then sleep 4; snap f10_post; log "10 post opened"; fi
go community 15; if tapt 'text="@[a-z0-9_.]+"'; then sleep 5; snap f10_profile; log "  member page opened"; fi
# 11) searching the Quran, 12) a recitation downloaded for offline
go quranSearch 15; snap f11_search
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
