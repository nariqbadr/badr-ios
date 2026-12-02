set -x
P=com.bawazirquran.app
mkdir -p shots
adb install -r app-debug.apk > shots/install.txt 2>&1
grant() { for perm in ACCESS_FINE_LOCATION ACCESS_COARSE_LOCATION POST_NOTIFICATIONS; do adb shell pm grant $P android.permission.$perm || true; done; }
grant
noanr() { for i in 1 2 3; do if adb shell dumpsys window windows | grep -q "Application Not Responding"; then adb shell input keyevent KEYCODE_BACK; sleep 6; fi; done; }
shot() { noanr $1; adb exec-out screencap -p > "shots/$1.png"; }
run() { adb shell am force-stop $P; sleep 1; adb shell am start -W -n $P/.MainActivity --ez shot true "$@" > /dev/null; }
adb shell cmd locale set-app-locales $P --locales ar || true
run --es tj 1; sleep 45
for pg in 1 426 2 3 600; do run --es tj 1 --es open page/$pg --es msize 1; sleep 22; shot tj-$pg-z1; done
for pg in 1 426; do run --es tj 1 --es open page/$pg --es msize 2; sleep 22; shot tj-$pg-z2; done
adb logcat -d -b crash > shots/crash.txt 2>&1 || true
ls -la shots
