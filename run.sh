set -x
P=com.bawazirquran.app
mkdir -p shots
adb root; sleep 3
adb shell "setprop persist.sys.locale ar-EG; setprop ctl.restart zygote"; sleep 40
adb wait-for-device; adb shell getprop persist.sys.locale > shots/locale.txt
adb install -r app.apk > shots/install.txt 2>&1
for perm in ACCESS_FINE_LOCATION ACCESS_COARSE_LOCATION POST_NOTIFICATIONS; do adb shell pm grant $P android.permission.$perm || true; done
sleep 5
# an «isn't responding» dialog of the slow emulator: press «Wait» (found by its text)
unanr() { for t in 1 2 3; do adb shell uiautomator dump /sdcard/u.xml >/dev/null 2>&1; b=$(adb shell cat /sdcard/u.xml | grep -oE 'text="(Wait|انتظار)"[^>]*bounds="\[[0-9]+,[0-9]+\]\[[0-9]+,[0-9]+\]"' | grep -oE '\[[0-9]+,[0-9]+\]' | head -1 | tr -d '[]' | tr ',' ' '); [ -z "$b" ] && return; adb shell input tap $b; sleep 5; done; }
shoot() {
  W=$(adb shell wm size | tail -1 | grep -oE '[0-9]+x[0-9]+' | cut -dx -f1); H=$(adb shell wm size | tail -1 | grep -oE '[0-9]+x[0-9]+' | cut -dx -f2)
  adb shell am force-stop $P; adb shell am start -W -n $P/.MainActivity --ez shot true --es open whatsnew > /dev/null; sleep 50; unanr; sleep 5
  for k in 1 2 3 4 5 6 7 8 9 10; do unanr; adb exec-out screencap -p > "shots/wn-$1-$k.png"; adb shell input touchscreen swipe $((W/2)) $((H*8/10)) $((W/2)) $((H*2/10)) 1500; sleep 8; done
}
shoot normal
adb shell wm size 720x1280; adb shell wm density 320; sleep 3
shoot small
adb shell wm size reset; adb shell wm density reset
adb logcat -d -b crash > shots/crash.txt 2>&1 || true
adb logcat -d | grep -iE "ANR in|bawazir" | tail -60 > shots/log.txt 2>&1 || true
ls -la shots
