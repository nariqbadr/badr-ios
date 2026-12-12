set -x
P=com.bawazirquran.app
mkdir -p shots
adb root; sleep 3; adb logcat -P "" 2>/dev/null || true
adb shell settings put secure immersive_mode_confirmations confirmed; sleep 20; adb shell am broadcast -a android.intent.action.CLOSE_SYSTEM_DIALOGS; adb shell input keyevent KEYCODE_HOME; sleep 5
adb shell svc wifi enable; adb shell svc data enable
for i in $(seq 1 60); do adb shell "echo | toybox nc -w 4 bawazirquran.com 443" >/dev/null 2>&1 && { echo "net ok $i" > shots/net.txt; break; }; [ $i = 20 ] && { adb shell svc wifi disable; sleep 3; adb shell svc wifi enable; }; sleep 8; done
adb install -r app.apk > shots/install.txt 2>&1
adb shell settings put global sysui_demo_allowed 1
adb shell am broadcast -a com.android.systemui.demo -e command enter
adb shell am broadcast -a com.android.systemui.demo -e command clock -e hhmm 0941
adb shell am broadcast -a com.android.systemui.demo -e command battery -e level 100 -e plugged false
adb shell am broadcast -a com.android.systemui.demo -e command network -e wifi show -e level 4
adb shell am broadcast -a com.android.systemui.demo -e command notifications -e visible false
X="--ez shot true --es theme silver --es tj 1 --ez makkah true --es uname 'عبدالرحمن بدر'"
op() { adb shell am force-stop $P; timeout 40 adb shell "am start -W -n $P/.MainActivity $X --es lang $2 --es open '$1'" > /dev/null; }
T=track-mx93da4hxj9j
op home ar; sleep 30
# «فقه نفسك»: the page, then its series opened and scrolled slowly
op fiqhtab ar; sleep 10
(sleep 2.5; adb shell input tap 540 570; sleep 3.5; adb shell input swipe 540 1900 540 1100 2200) &
adb shell screenrecord --time-limit 11 --bit-rate 16000000 /sdcard/f.mp4; sleep 2; adb pull /sdcard/f.mp4 shots/fiqh.mp4; adb shell rm /sdcard/f.mp4
adb exec-out screencap -p > shots/fiqh-end.png
# the full player in English, twice (the last run showed «isn't responding» once)
for n in 1 2; do op "readplay/$T/380" en; sleep 12; timeout 40 adb shell "am start -W -n $P/.MainActivity $X --es lang en --es open player" > /dev/null; sleep 8; adb exec-out screencap -p > shots/player-en-$n.png; done
adb logcat -d -s ActivityManager:E | grep -i "anr" | tail -5 > shots/anr.txt
timeout 20 adb logcat -d -b crash > shots/crash.txt 2>&1 || true
