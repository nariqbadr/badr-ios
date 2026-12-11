set -x
P=com.bawazirquran.app
mkdir -p shots
adb root; sleep 3
adb shell settings put secure immersive_mode_confirmations confirmed; sleep 20; adb shell am broadcast -a android.intent.action.CLOSE_SYSTEM_DIALOGS; adb shell input keyevent KEYCODE_HOME; sleep 5
for i in 1 2 3 4 5 6; do adb shell ping -c1 -W3 8.8.8.8 >/dev/null 2>&1 && break; sleep 10; done
adb install -r app.apk > shots/install.txt 2>&1
for perm in POST_NOTIFICATIONS ACCESS_FINE_LOCATION ACCESS_COARSE_LOCATION; do adb shell pm grant $P android.permission.$perm || true; done
adb shell appops set $P SCHEDULE_EXACT_ALARM allow || true
adb shell settings put global sysui_demo_allowed 1
adb shell am broadcast -a com.android.systemui.demo -e command enter
adb shell am broadcast -a com.android.systemui.demo -e command clock -e hhmm 0941
adb shell am broadcast -a com.android.systemui.demo -e command battery -e level 100 -e plugged false
adb shell am broadcast -a com.android.systemui.demo -e command network -e wifi show -e level 4
adb shell am broadcast -a com.android.systemui.demo -e command notifications -e visible false
adb shell settings put system show_touches 0
X="--ez shot true --es lang ar --es theme silver --ez makkah true --es uname 'عبدالرحمن بدر'"
LOG=shots/log.txt
S=""; N=0
cap() { f=$(printf "%s-%02d" $S $N); timeout 25 adb exec-out screencap -p > shots/$f.png; echo "$f $*" >> $LOG; N=$((N+1)); }
start() { S=$1; N=0; adb shell am force-stop $P; timeout 40 adb shell "am start -W -n $P/.MainActivity $X --es open '$2'" > /dev/null; sleep $3; cap start; }
drag() { y0=${1:-1700}; y1=${2:-1100}; c="input motionevent DOWN 540 $y0"; for k in 1 2 3 4 5 6 7 8; do c="$c; input motionevent MOVE 540 $((y0 + (y1-y0)*k/8))"; done; adb shell "$c; sleep 0.6; input motionevent UP 540 $y1"; sleep 1.6; cap drag 540 $y0 540 $y1; }
hdrag() { y=$1; x0=$2; x1=$3; c="input motionevent DOWN $x0 $y"; for k in 1 2 3 4 5 6 7 8; do c="$c; input motionevent MOVE $((x0 + (x1-x0)*k/8)) $y"; done; adb shell "$c; sleep 0.6; input motionevent UP $x1 $y"; sleep 1.6; cap drag $x0 $y $x1 $y; }
tap() { adb shell input tap $1 $2; sleep ${3:-1.2}; cap tap $1 $2 $4; }
dump() { adb shell uiautomator dump /sdcard/u.xml >/dev/null 2>&1; adb pull /sdcard/u.xml /tmp/u.xml >/dev/null 2>&1; }
# scroll until TEXT sits between y0 and y1 (each step captured), then print its x y
seek() { for k in 1 2 3 4 5 6 7 8 9 10; do dump; r=$(python3 f.py /tmp/u.xml text "$1" ${2:-500} ${3:-1700}); [ -n "$r" ] && { echo "$r"; return; }; drag 1700 ${4:-1150} >/dev/null; done; }
# 1) home
start home home 24; for i in 1 2 3 4 5 6; do drag; done
# 2) recitations
start rec recitations 18; for i in 1 2 3 4; do drag; done
# 3) prayer settings: the night prayer's voice, «صلِّ على محمد ﷺ», the iqama, the adhan — each played
start set prayerSettings 16
r=$(seek "استماع" 900 1750); set -- $r; [ -n "$1" ] && tap $1 $2 1.5 qiyam
sleep 2
r=$(seek "صلِّ على محمد ﷺ" 500 1200); dump; r=$(python3 f.py /tmp/u.xml text "استماع" 600 2050); set -- $r; [ -n "$1" ] && tap $1 $2 1.5 salawat
sleep 2
r=$(seek "تنبيه وقت الإقامة" 500 1500); set -- $r; dump; if [ "$(python3 f.py /tmp/u.xml has 'صوت الإقامة')" = no ] && [ -n "$2" ]; then tap 120 $2 1.5 iqon; fi
r=$(seek "صوت الإقامة" 400 900); dump; r=$(python3 f.py /tmp/u.xml after "صوت الإقامة"); set -- $r; [ -n "$1" ] && tap $1 $2 2.5 iqama
sleep 2
r=$(seek "صوت الأذان" 400 900); dump; r=$(python3 f.py /tmp/u.xml after "صوت الأذان"); set -- $r; [ -n "$1" ] && tap $1 $2 3 adhan
sleep 3; cap hold
adb shell "cd /data/data/$P/files && ls -la adhan" > shots/adhan-ls.txt 2>&1
adb shell "cd /data/data/$P/files && tar -cf /sdcard/adhan.tar adhan" ; adb pull /sdcard/adhan.tar shots/adhan.tar
# 4) adhkar: the counter tapped
start adh adhkar 14; for i in 1 2 3 4; do tap 540 1250 0.7; done; drag
# 5) widgets, community
start wid widgets 16; for i in 1 2 3; do drag; done
start com community 18; for i in 1 2 3; do drag; done
# 6) the maker: preview with the sound, then the templates
start mk maker 20; dump; r=$(python3 f.py /tmp/u.xml text "معاينة بالصوت" 0 2400); set -- $r; [ -n "$1" ] && tap $1 $2 9 preview
drag 1800 1300; dump; cp /tmp/u.xml shots/mk-u.xml; hdrag 1500 300 900
timeout 20 adb logcat -d -b crash > shots/crash.txt 2>&1 || true
