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
kill $GEO 2>/dev/null
kill $GEO 2>/dev/null
notes() { # $1 label: the app's notifications now (title + channel)
  echo "--- $1" >> shots/adhan.txt
  adb shell dumpsys notification --noredact | tr -d '\r' | awk -v P=$P '/NotificationRecord\(/{on=index($0,"pkg="P)>0} on&&/(id=|android.title=|channel=|mChannel=|android.text=)/' | grep -E "NotificationRecord|android.title=|android.text=" | sed 's/^ *//' | cut -c1-150 >> shots/adhan.txt
}
shade() { adb shell cmd statusbar expand-notifications; sleep 2; snap "$1"; adb shell cmd statusbar collapse; sleep 1; }
ringer() { echo "ringer: $(adb shell dumpsys audio | tr -d '\r' | grep -m1 -iE 'ringer mode \(external\)|mRingerMode|ringer mode:')" >> shots/adhan.txt; }
adhan() { adb shell "am broadcast -n $P/.prayer.AdhanReceiver --es kind adhan --es key maghrib --es name 'المغرب' --el at $(($(date +%s)*1000))" >> shots/adhan.txt 2>&1; }
for v in old new; do
  echo "===== $v: $(adb shell dumpsys package $P 2>/dev/null | grep -m1 versionName)" >> shots/adhan.txt
  setup $v.apk $v
  echo "===== $v: $(adb shell dumpsys package $P | grep -m1 versionName | tr -d '\r')" >> shots/adhan.txt
  adb shell am force-stop $P; adb shell am start -W -n $P/.MainActivity >/dev/null; sleep 12; adb shell input keyevent HOME; sleep 2
  # A) the phone ringing normally: the adhan, then the power button / «إيقاف» stops it
  adb shell cmd media_session volume --stream 2 --set 5 >/dev/null 2>&1; adb shell cmd audio set-ringer-mode normal >/dev/null 2>&1; ringer
  adb logcat -c; adhan; sleep 8; notes "$v A: while the adhan sounds"; shade "${v}_A1_sounding"
  adb shell am startservice -n $P/.prayer.AdhanService -a bz.adhan.stop >/dev/null 2>&1; sleep 4
  notes "$v A: after the adhan is stopped"; shade "${v}_A2_after"
  adb logcat -d | grep -iE "AdhanService|MediaPlayer.*error|FATAL" | tail -5 >> shots/adhan.txt
  # B) the phone on vibrate / silent («يرنّ حتى في الصامت» off, as it starts)
  adb shell am force-stop $P; sleep 1; adb shell am start -W -n $P/.MainActivity >/dev/null; sleep 8; adb shell input keyevent HOME; sleep 2
  adb shell cmd audio set-ringer-mode vibrate >/dev/null 2>&1; adb shell cmd media_session volume --stream 2 --set 0 >/dev/null 2>&1; sleep 1; ringer
  adhan; sleep 8; notes "$v B: phone on vibrate"; shade "${v}_B_vibrate"
  adb shell cmd audio set-ringer-mode normal >/dev/null 2>&1; adb shell cmd media_session volume --stream 2 --set 5 >/dev/null 2>&1
  # C) every other alert, one after another (each stays in the notifications)
  adb shell am force-stop $P; sleep 1; adb shell am start -W -n $P/.MainActivity >/dev/null; sleep 8; adb shell input keyevent HOME; sleep 2
  for k in "pre maghrib" "iqama maghrib" "salawat salawat" "notify qiyam" "notify duha" "kahf kahf" "fsunnah fsunnah" "wird wird" "notify fajr"; do
    set -- $k; adb shell "am broadcast -n $P/.prayer.AdhanReceiver --es kind $1 --es key $2 --es name 'المغرب'" >/dev/null 2>&1; sleep 3
  done
  notes "$v C: all the alerts"; shade "${v}_C_all"
  # D) the alarms set on the phone's clock (exact or not, and when)
  echo "--- $v D: alarms" >> shots/adhan.txt
  adb shell dumpsys alarm | tr -d '\r' | grep -B1 -A3 "$P" | grep -E "RTC_WAKEUP|origWhen|tag=|exactAllowReason|policyWhenElapsed|window=" | sed 's/^ *//' | cut -c1-160 | head -60 >> shots/adhan.txt
done
timeout 60 adb logcat -d -b crash > shots/crash.txt 2>&1 || true
