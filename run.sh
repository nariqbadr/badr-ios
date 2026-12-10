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
adb shell am broadcast -a com.android.systemui.demo -e command network -e mobile show -e datatype none -e level 4
adb shell am broadcast -a com.android.systemui.demo -e command notifications -e visible false
# the touches shown, as a person using the app
adb shell settings put system show_touches 1
X="--ez shot true --es lang ar --es theme silver --ez makkah true --es uname 'عبدالرحمن بدر'"
tapt() { adb shell uiautomator dump /sdcard/u.xml >/dev/null 2>&1; b=$(adb shell cat /sdcard/u.xml | grep -o "<node[^>]*text=\"$1\"[^>]*>" | head -1 | grep -o 'bounds="[^"]*"' | grep -o '[0-9]*' | tr '\n' ' '); echo "tap $1: $b" >> shots/taps.txt; set -- $b; [ -n "$4" ] && adb shell input tap $(( ($1+$3)/2 )) $(( ($2+$4)/2 )); }
start() { adb shell am force-stop $P; timeout 40 adb shell "am start -W -n $P/.MainActivity $X --es open '$1'" > /dev/null; sleep $2; }
recb() { adb shell screenrecord --time-limit $2 --bit-rate 16000000 /sdcard/$1.mp4 & RP=$!; sleep 1.5; }
rece() { wait $RP; sleep 2; adb pull /sdcard/$1.mp4 shots/R-$1.mp4; adb shell rm /sdcard/$1.mp4; }
sw() { adb shell input swipe 540 1750 540 1150 ${1:-1800}; sleep ${2:-1.1}; }
# 1) home: slow, steady scrolling
start home 22; recb home 14; sleep 1.5; sw; sw; sw; sw; sw 1800 1.5; rece home
# 2) recitations
start recitations 18; recb recitations 12; sleep 1.2; sw; sw; sw; sw 1800 1.5; rece recitations
# 3) the mushaf following Sheikh Khalid in Al-Najm from 6:00
adb logcat -c; start "mushafplay/track-mx93da4hxj9j/360" 8; adb shell cat /proc/uptime > shots/mus-uptime.txt
recb mushaf 24; sleep 23; rece mushaf; adb logcat -d -s BZRD > shots/bzrd-mushaf.txt
# 4) the Tajweed toggled (Al-Hashr page)
adb shell am force-stop $P; timeout 40 adb shell "am start -W -n $P/.MainActivity $X --es tj 0 --es open 'page/548'" > /dev/null; sleep 16
recb tajweed 12; sleep 2.5; adb shell input tap 260 320; sleep 4.5; adb shell input tap 260 320; sleep 2; adb shell input tap 260 320; sleep 2; rece tajweed
# 5) the design maker: its preview with the sound, then its templates
start maker 20; recb maker 18; sleep 1.5; tapt "معاينة بالصوت"; sleep 9; adb shell input swipe 540 1800 540 1300 1500; sleep 2; adb shell input swipe 900 1500 300 1500 1500; sleep 3; rece maker
# 6) a clip on a recitation's video
start clip 22; recb clip 14; sleep 2; adb shell input swipe 540 1800 540 1300 1500; sleep 3; adb shell input swipe 540 1300 540 1800 1500; sleep 6; rece clip
# 7) the prayer's settings: the adhan, the iqama and their voices, the night prayer, «صلِّ على محمد ﷺ»
start prayerSettings 16; recb settings 22; sleep 1.5; for i in 1 2 3 4 5 6 7 8; do sw 1800 1.2; done; rece settings
# 8) adhkar: the counter tapped
start adhkar 14; recb adhkar 9; sleep 1.5; for i in 1 2 3 4; do adb shell input tap 540 1250; sleep 0.8; done; sw; sleep 1.5; rece adhkar
# 9) widgets, community, live
start widgets 16; recb widgets 10; sleep 1.2; sw; sw; sw 1800 1.5; rece widgets
start community 18; recb community 10; sleep 1.2; sw; sw; sw 1800 1.5; rece community
start live 20; recb live 8; sleep 7; rece live
# 10) «اقرأ واستمع» with Sheikh Khalid (the band as in the mushaf)
adb logcat -c; start "readplay/track-mx93da4hxj9j/360" 6; adb shell cat /proc/uptime > shots/read-uptime.txt
recb read 20; sleep 19; rece read; adb logcat -d -s BZRD > shots/bzrd.txt
timeout 25 adb exec-out screencap -p > shots/S-read.png
timeout 20 adb logcat -d -b crash > shots/crash.txt 2>&1 || true
