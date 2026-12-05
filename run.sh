set -x
P=com.bawazirquran.app
mkdir -p shots
adb root; sleep 3
adb shell "setprop persist.sys.locale ar-EG; setprop ctl.restart zygote"; sleep 40
adb wait-for-device
adb install -r app.apk > shots/install.txt 2>&1
for perm in ACCESS_FINE_LOCATION ACCESS_COARSE_LOCATION POST_NOTIFICATIONS; do adb shell pm grant $P android.permission.$perm || true; done
adb shell settings put system accelerometer_rotation 0
adb shell wm size > shots/size.txt
unanr() { for t in 1 2 3; do adb shell uiautomator dump /sdcard/u.xml >/dev/null 2>&1; b=$(adb shell cat /sdcard/u.xml | grep -oE 'text="(Wait|انتظار)"[^>]*bounds="\[[0-9]+,[0-9]+\]\[[0-9]+,[0-9]+\]"' | grep -oE '\[[0-9]+,[0-9]+\]' | head -1 | tr -d '[]' | tr ',' ' '); [ -z "$b" ] && return; adb shell input tap $b; sleep 5; done; }
shot() { adb exec-out screencap -p > "shots/$1.png"; }
open() { adb shell am force-stop $P; adb shell am start -W -n $P/.MainActivity --ez shot true --es theme silver --es open "$1" > /dev/null; sleep "$2"; unanr; }
swipe_up() { W=$(adb shell wm size | grep -oE '[0-9]+x[0-9]+' | tail -1); w=${W%x*}; h=${W#*x}; adb shell input swipe $((w/2)) $((h*3/4)) $((w/2)) $((h/4)) 500; sleep 2; }
# a tablet's screen on the phone emulator (the tablet emulator kept going offline): 2560x1600 at 320 dpi = 1280x800 dp
adb shell wm density 320
for sz in 2560x1600 1600x2560; do
  adb shell wm size $sz; sleep 5
  open home 40
  for pg in home recitations quran page/50 adhkar community readtrack; do
    n=$(echo $pg | tr '/' '-')
    open $pg 10; shot "$sz-$n-a"; swipe_up; shot "$sz-$n-b"
  done
done
adb shell wm size reset; adb shell wm density reset
adb logcat -d -b crash > shots/crash.txt 2>&1 || true
ls -la shots
