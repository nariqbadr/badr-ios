set -x
P=com.bawazirquran.app
mkdir -p shots
adb root; sleep 3
adb shell "setprop persist.sys.locale ar-EG; setprop ctl.restart zygote"; sleep 40
adb wait-for-device
adb install -r app.apk > shots/install.txt 2>&1
for perm in ACCESS_FINE_LOCATION ACCESS_COARSE_LOCATION POST_NOTIFICATIONS; do adb shell pm grant $P android.permission.$perm || true; done
adb shell settings put system accelerometer_rotation 0; adb shell settings put system user_rotation 1; sleep 6
adb shell wm size > shots/size.txt
unanr() { for t in 1 2 3; do adb shell uiautomator dump /sdcard/u.xml >/dev/null 2>&1; b=$(adb shell cat /sdcard/u.xml | grep -oE 'text="(Wait|انتظار)"[^>]*bounds="\[[0-9]+,[0-9]+\]\[[0-9]+,[0-9]+\]"' | grep -oE '\[[0-9]+,[0-9]+\]' | head -1 | tr -d '[]' | tr ',' ' '); [ -z "$b" ] && return; adb shell input tap $b; sleep 5; done; }
shot() { adb exec-out screencap -p > "shots/$1.png"; }
open() { adb shell am force-stop $P; adb shell am start -W -n $P/.MainActivity --ez shot true --es theme silver --es open "$1" > /dev/null; sleep "$2"; unanr; }
swipe_up() { adb shell input swipe 800 2000 800 700 500; sleep 2; }
open home 45
for pg in home recitations quran adhkar community fiqh prayer library about page/50 readtrack; do
  n=$(echo $pg | tr '/' '-')
  open $pg 12; shot "p-$n-a"; swipe_up; shot "p-$n-b"
done
adb logcat -d -b crash > shots/crash.txt 2>&1 || true
ls -la shots
