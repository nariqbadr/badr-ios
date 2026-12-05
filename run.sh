set -x
P=com.bawazirquran.app
mkdir -p shots
adb root; sleep 3
adb shell "setprop persist.sys.locale ar-EG; setprop ctl.restart zygote"; sleep 40
adb wait-for-device
adb install -r app.apk > shots/install.txt 2>&1
adb shell wm size > shots/size.txt; adb shell wm density >> shots/size.txt
for perm in ACCESS_FINE_LOCATION ACCESS_COARSE_LOCATION POST_NOTIFICATIONS; do adb shell pm grant $P android.permission.$perm || true; done
unanr() { for t in 1 2 3; do adb shell uiautomator dump /sdcard/u.xml >/dev/null 2>&1; b=$(adb shell cat /sdcard/u.xml | grep -oE 'text="(Wait|انتظار)"[^>]*bounds="\[[0-9]+,[0-9]+\]\[[0-9]+,[0-9]+\]"' | grep -oE '\[[0-9]+,[0-9]+\]' | head -1 | tr -d '[]' | tr ',' ' '); [ -z "$b" ] && return; adb shell input tap $b; sleep 5; done; }
shot() { adb exec-out screencap -p > "shots/$1.png"; }
open() { adb shell am force-stop $P; adb shell am start -W -n $P/.MainActivity --ez shot true --es theme silver --es open "$1" > /dev/null; sleep "$2"; unanr; }
swipe_up() { W=$(adb shell wm size | grep -oE '[0-9]+x[0-9]+' | tail -1); w=${W%x*}; h=${W#*x}; adb shell input swipe $((w/2)) $((h*3/4)) $((w/2)) $((h/4)) 500; sleep 2; }
rot() { adb shell settings put system accelerometer_rotation 0; adb shell settings put system user_rotation $1; sleep 4; }
open home 45
for o in 0 1; do
  rot $o
  for pg in home recitations quran adhkar community fiqh prayer live library about timeline maker; do
    open $pg 12; shot "$o-$pg-a"; swipe_up; shot "$o-$pg-b"
  done
done
adb logcat -d -b crash > shots/crash.txt 2>&1 || true
adb logcat -d | grep -iE "AndroidRuntime|FATAL|bawazir.*(Exception|Error)" | tail -100 > shots/log.txt 2>&1 || true
ls -la shots
