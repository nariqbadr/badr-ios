set -x
P=com.bawazirquran.app
mkdir -p shots
adb root; sleep 3
adb shell settings put secure immersive_mode_confirmations confirmed; sleep 20; adb shell am broadcast -a android.intent.action.CLOSE_SYSTEM_DIALOGS; adb shell input keyevent KEYCODE_HOME; sleep 5
for i in 1 2 3 4 5 6; do adb shell ping -c1 -W3 8.8.8.8 >/dev/null 2>&1 && break; sleep 10; done
adb install -r app.apk > shots/install.txt 2>&1
adb shell settings put global sysui_demo_allowed 1
adb shell am broadcast -a com.android.systemui.demo -e command enter
adb shell am broadcast -a com.android.systemui.demo -e command clock -e hhmm 0941
adb shell am broadcast -a com.android.systemui.demo -e command battery -e level 100 -e plugged false
adb shell am broadcast -a com.android.systemui.demo -e command network -e wifi show -e level 4
adb shell am broadcast -a com.android.systemui.demo -e command notifications -e visible false
adb shell settings put system show_touches 1
X="--ez shot true --es lang ar --es theme silver --ez makkah true --es uname 'عبدالرحمن بدر'"
LOG=shots/log.txt
T0=0
now() { python3 -c "import time;print(round(time.time()-$T0,2))"; }
lg() { echo "$S $(now) $*" >> $LOG; }
start() { S=$1; adb shell am force-stop $P; timeout 40 adb shell "am start -W -n $P/.MainActivity $X --es open '$2'" > /dev/null; sleep $3; }
recb() { adb shell screenrecord --time-limit ${1:-170} --bit-rate 12000000 /sdcard/$S.mp4 & RP=$!; T0=$(python3 -c "import time;print(time.time())"); sleep 2; lg rec; }
rece() { adb shell pkill -INT screenrecord; wait $RP; sleep 2; adb pull /sdcard/$S.mp4 shots/R-$S.mp4; adb shell rm /sdcard/$S.mp4; }
drag() { y0=${1:-1700}; y1=${2:-1100}; lg drag 540 $y0 540 $y1; adb shell input swipe 540 $y0 540 $y1 ${3:-1600}; sleep 2.6; lg still; }
hdrag() { lg drag $2 $1 $3 $1; adb shell input swipe $2 $1 $3 $1 1500; sleep 2.6; lg still; }
tap() { lg tap $1 $2 $4; adb shell input tap $1 $2; sleep ${3:-1.5}; lg still; }
dump() { timeout 40 adb shell uiautomator dump /sdcard/u.xml >/dev/null 2>&1; timeout 15 adb shell cat /sdcard/u.xml > /tmp/u.xml; cp /tmp/u.xml shots/u-$S.xml; }
seek() { R=""; for k in 1 2 3 4 5 6 7 8 9 10 11 12; do dump; R=$(python3 f.py /tmp/u.xml text "$1" ${2:-500} ${3:-1700}); [ -n "$R" ] && return; drag 1700 ${4:-1150}; done; }
# 1) home
start home home 24; recb 80; for i in 1 2 3 4 5 6; do drag; done; rece
# 2) recitations
start rec recitations 18; recb 60; for i in 1 2 3 4; do drag; done; rece
# 3) adhkar: the counter tapped
start adh adhkar 14; recb 40; for i in 1 2 3 4; do tap 540 1250 0.8; done; drag; rece
# 4) widgets, community
start wid widgets 16; recb 40; for i in 1 2 3; do drag; done; rece
start com community 18; recb 40; for i in 1 2 3; do drag; done; rece
# 5) the maker: preview with the sound, then the templates
start mk maker 20; recb 60; dump; r=$(python3 f.py /tmp/u.xml text "معاينة بالصوت" 0 2400); set -- $r; [ -n "$1" ] && tap $1 $2 9 preview; drag 1800 1300; hdrag 1500 300 900; rece
# 6) prayer settings: the night prayer's voice, «صلِّ على محمد ﷺ», the iqama, the adhan — each played
for perm in POST_NOTIFICATIONS; do adb shell pm grant $P android.permission.$perm || true; done
adb shell appops set $P SCHEDULE_EXACT_ALARM allow || true
start set prayerSettings 16; recb 175
seek "استماع" 700 1900; set -- $R; [ -n "$1" ] && tap $1 $2 3 qiyam
seek "صلِّ على محمد ﷺ" 500 1200; dump; r=$(python3 f.py /tmp/u.xml text "استماع" 600 2050); set -- $r; [ -n "$1" ] && tap $1 $2 3 salawat
seek "تنبيه وقت الإقامة" 500 1500; set -- $R; dump; if [ "$(python3 f.py /tmp/u.xml has 'صوت الإقامة')" = no ] && [ -n "$2" ]; then tap 120 $2 1.5 iqon; fi
seek "صوت الإقامة" 400 900; dump; r=$(python3 f.py /tmp/u.xml after "صوت الإقامة"); set -- $r; [ -n "$1" ] && tap $1 $2 4 iqama
seek "صوت الأذان" 400 900; dump; r=$(python3 f.py /tmp/u.xml after "صوت الأذان"); set -- $r; [ -n "$1" ] && tap $1 $2 5 adhan
rece
adb shell "ls -la /data/data/$P/files/adhan" > shots/adhan-ls.txt 2>&1
adb shell "tar -cf /sdcard/adhan.tar -C /data/data/$P/files adhan"; adb pull /sdcard/adhan.tar shots/adhan.tar
timeout 20 adb logcat -d -b crash > shots/crash.txt 2>&1 || true
