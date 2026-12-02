set -x
P=com.bawazirquran.app
mkdir -p shots
adb install -r app-debug.apk > shots/install.txt 2>&1
for perm in ACCESS_FINE_LOCATION ACCESS_COARSE_LOCATION POST_NOTIFICATIONS; do adb shell pm grant $P android.permission.$perm || true; done
noanr() { for i in 1 2 3; do if adb shell dumpsys window windows | grep -q "Application Not Responding"; then echo "anr before $1" >> shots/anr.txt; adb shell input keyevent KEYCODE_BACK; sleep 6; fi; done; }
shot() { noanr $1; adb exec-out screencap -p > "shots/$1.png"; }
run() { adb shell am force-stop $P; sleep 1; adb shell am start -W -n $P/.MainActivity --ez shot true "$@" > /dev/null; }
run; sleep 40
run --es open page/293 --es msize 2; sleep 25; shot zoom2-293
run --es open page/293 --es msize 3; sleep 20; shot zoom3-293
run --es open page/293 --es msize 2 --ez mfull true; sleep 20; adb shell input tap 860 300; sleep 3; shot full-zoom2-293
run --es open page/1 --es msize 2; sleep 20; shot zoom2-1
adb logcat -d -b crash > shots/crash.txt 2>&1 || true
ls -la shots
