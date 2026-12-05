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
unanr() { for t in 1 2 3; do adb shell uiautomator dump /sdcard/u.xml >/dev/null 2>&1; b=$(adb shell cat /sdcard/u.xml | grep -oE 'text="(Wait|انتظار)"[^>]*bounds="\[[0-9]+,[0-9]+\]\[[0-9]+,[0-9]+\]"' | grep -oE '\[[0-9]+,[0-9]+\]' | head -1 | tr -d '[]' | tr ',' ' '); [ -z "$b" ] && return; adb shell input tap $b; sleep 5; done; }
go() { adb shell am force-stop $P; adb shell am start -W -n $P/.MainActivity --ez shot true --es open "$2" > /dev/null; sleep "$3"; unanr; sleep 3; adb exec-out screencap -p > "shots/$1.png"; }
go() { adb shell am force-stop $P; adb shell am start -W -n $P/.MainActivity --ez shot true --es theme silver --es tj "$4" --es open "$2" > /dev/null; sleep "$3"; unanr; sleep 3; adb exec-out screencap -p > "shots/$1.png"; }
sc() { # name, extra flags
  adb shell am force-stop $P; adb shell am start -W -n $P/.MainActivity --ez shot true $2 --es open intro > /dev/null; sleep 5; adb exec-out screencap -p > "shots/$1-i1.png"; sleep 3; adb exec-out screencap -p > "shots/$1-i2.png"
  adb shell am force-stop $P; adb shell am start -W -n $P/.MainActivity --ez shot true $2 --es open home > /dev/null; sleep 25; unanr; sleep 2; adb exec-out screencap -p > "shots/$1-home.png"
}
adb shell am start -W -n $P/.MainActivity --ez shot true --es open home > /dev/null; sleep 40; unanr
adb shell date 120505002026.00 || true; sleep 2
adb shell service call alarm 3 s16 Asia/Riyadh || true; sleep 5; adb shell date > shots/date.txt
adb shell am start -W -n $P/.MainActivity --ez shot true --es theme silver --es open home > /dev/null; sleep 40; unanr
# prayer at 8 in the morning in Makkah: «الظهر» next
adb shell am force-stop $P; adb shell am start -W -n $P/.MainActivity --ez shot true --es theme silver --es open prayer > /dev/null; sleep 35; unanr; sleep 3; unanr; adb exec-out screencap -p > shots/prayer-top.png
adb shell input swipe 540 1900 540 1250 800; sleep 4; unanr; adb exec-out screencap -p > shots/prayer.png
# the app icon on the phone's own launcher: before, then switched to «ليل أزرق» the way the app switches it (enable the new alias, disable the old)
adb shell am force-stop $P; adb shell input keyevent KEYCODE_HOME; sleep 3; adb shell input swipe 540 1800 540 400 400; sleep 4; adb exec-out screencap -p > shots/icon-1-before.png
adb shell pm enable $P/com.bawazirquran.app.Icon_nightblue; adb shell pm disable $P/com.bawazirquran.app.Launcher > shots/icon-pm.txt 2>&1
sleep 3; adb shell input keyevent KEYCODE_HOME; sleep 3; adb shell input swipe 540 1800 540 400 400; sleep 5; adb exec-out screencap -p > shots/icon-2-after.png
adb shell monkey -p $P -c android.intent.category.LAUNCHER 1 > shots/icon-launch.txt 2>&1; sleep 15; adb exec-out screencap -p > shots/icon-3-opened.png
adb shell wm size > shots/size.txt
adb logcat -d -b crash > shots/crash.txt 2>&1 || true
kill $GEO 2>/dev/null || true
ls -la shots
