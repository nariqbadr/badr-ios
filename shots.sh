set -x
P=com.bawazirquran.app
mkdir -p shots
adb install -r app-debug.apk > shots/install.txt 2>&1
grant() { for perm in ACCESS_FINE_LOCATION ACCESS_COARSE_LOCATION POST_NOTIFICATIONS; do adb shell pm grant $P android.permission.$perm || true; done; }
grant
noanr() { for i in 1 2 3; do if adb shell dumpsys window windows | grep -q "Application Not Responding"; then echo "ANR before $1" >> shots/anr.txt; adb shell input keyevent KEYCODE_BACK; sleep 6; fi; done; }
shot() { noanr $1; adb exec-out screencap -p > "shots/$1.png"; }
run() { adb shell am force-stop $P; sleep 1; adb shell am start -W -n $P/.MainActivity --ez shot true "$@" > /dev/null; }
adb shell cmd locale set-app-locales $P --locales ur || true
run --es tj 1 --es theme parchment; sleep 45
run --es tj 1 --es theme parchment --es open page/1 --es msize 1; sleep 22; shot ur-p1
run --es tj 1 --es theme parchment --es open page/2 --es msize 1; sleep 22; shot ur-p2
adb shell cmd locale set-app-locales $P --locales en || true
run --es tj 1 --es theme parchment --es open page/1 --es msize 1; sleep 22; shot en-p1
run --es tj 1 --es theme dark --es open page/426 --es msize 2; sleep 22; shot en-z2-426
adb shell cmd locale set-app-locales $P --locales ar || true
run --es tj 1 --es theme parchment --es open page/2 --es msize 1 --ez mfull true --ei tapayah 13; sleep 24; shot ar-full-menu-2
run --es tj 0 --es theme dark --es open page/50 --es msize 2.5; sleep 22; shot ar-z25-50
adb logcat -c
run --es tj 1 --es theme parchment --es open page/7 --es msize 3 --ei mplay 50; sleep 12
for i in 1 2 3 4 5 6 7 8; do sleep 7; shot follow3-$i; done
adb logcat -d | grep -E "BZFOLLOW" > shots/follow3.txt
adb logcat -d -b crash > shots/crash.txt 2>&1 || true
ls -la shots
