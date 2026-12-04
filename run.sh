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
adb shell wm size 1080x2160; adb shell wm density 440; sleep 5
unanr() { for t in 1 2 3; do adb shell uiautomator dump /sdcard/u.xml >/dev/null 2>&1; b=$(adb shell cat /sdcard/u.xml | grep -oE 'text="(Wait|انتظار)"[^>]*bounds="\[[0-9]+,[0-9]+\]\[[0-9]+,[0-9]+\]"' | grep -oE '\[[0-9]+,[0-9]+\]' | head -1 | tr -d '[]' | tr ',' ' '); [ -z "$b" ] && return; adb shell input tap $b; sleep 5; done; }
go() { adb shell am force-stop $P; adb shell am start -W -n $P/.MainActivity --ez shot true --es open "$2" > /dev/null; sleep "$3"; unanr; sleep 3; adb exec-out screencap -p > "shots/$1.png"; }
go() { adb shell am force-stop $P; adb shell am start -W -n $P/.MainActivity --ez shot true --es theme silver --es tj "$4" --es open "$2" > /dev/null; sleep "$3"; unanr; sleep 3; adb exec-out screencap -p > "shots/$1.png"; }
go home home 50 0
go mushaf mushaf 40 1
go recitations recitations 35 0
go watch watch 40 0
go prayer prayer 35 0
go adhkar adhkar 25 0
go listen listen 30 0
go read read 30 0
go mushaf mushaf 40 1
adb logcat -d -b crash > shots/crash.txt 2>&1 || true
kill $GEO 2>/dev/null || true
ls -la shots
