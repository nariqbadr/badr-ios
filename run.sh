set -x
P=com.bawazirquran.app
mkdir -p shots
adb root; sleep 3
adb shell "setprop persist.sys.locale ar-EG; setprop ctl.restart zygote"; sleep 40
adb wait-for-device
adb install -r app.apk > shots/install.txt 2>&1
for perm in ACCESS_FINE_LOCATION ACCESS_COARSE_LOCATION POST_NOTIFICATIONS; do adb shell pm grant $P android.permission.$perm || true; done
( for i in $(seq 1 600); do adb emu geo fix 39.8262 21.4225 >/dev/null 2>&1; sleep 3; done ) &
GEO=$!
sleep 5
unanr() { for t in 1 2 3; do adb shell uiautomator dump /sdcard/u.xml >/dev/null 2>&1; b=$(adb shell cat /sdcard/u.xml | grep -oE 'text="(Wait|انتظار)"[^>]*bounds="\[[0-9]+,[0-9]+\]\[[0-9]+,[0-9]+\]"' | grep -oE '\[[0-9]+,[0-9]+\]' | head -1 | tr -d '[]' | tr ',' ' '); [ -z "$b" ] && return; adb shell input tap $b; sleep 5; done; }
go() { adb shell am force-stop $P; adb shell am start -W -n $P/.MainActivity --ez shot true --es open "$2" > /dev/null; sleep "$3"; unanr; sleep 3; adb exec-out screencap -p > "shots/$1.png"; }
# the intro, at a few moments
adb shell am force-stop $P; adb shell am start -W -n $P/.MainActivity --ez shot true --es open intro > /dev/null
for t in 1 2 3 4 5 6; do sleep 1.2; adb exec-out screencap -p > "shots/intro-$t.png"; done
go home home 50
go mushaf mushaf 40
go recitations recitations 35
go prayer prayer 35
go adhkar adhkar 25
go watch watch 40
go listen listen 30
go read read 30
go library library 25
go theme theme 30
adb shell input swipe 540 1900 540 700 1500; sleep 5; adb exec-out screencap -p > shots/theme2.png
adb shell input swipe 540 1900 540 700 1500; sleep 5; adb exec-out screencap -p > shots/theme3.png
adb shell input keyevent KEYCODE_HOME; sleep 5; adb exec-out screencap -p > shots/launcher.png
adb logcat -d -b crash > shots/crash.txt 2>&1 || true
kill $GEO 2>/dev/null || true
ls -la shots
