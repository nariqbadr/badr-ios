set -x
P=com.bawazirquran.app
mkdir -p shots
adb install -r app-debug.apk > shots/install.txt 2>&1
for perm in ACCESS_FINE_LOCATION ACCESS_COARSE_LOCATION POST_NOTIFICATIONS; do adb shell pm grant $P android.permission.$perm || true; done
shot() { adb exec-out screencap -p > "shots/$1.png"; }
run() { adb shell am force-stop $P; adb shell am start -W -n $P/.MainActivity --ez shot true "$@" > /dev/null; }
# a first launch to fetch the site's data
run; sleep 40
# the mushaf in gold: as it is, magnified ×2, «ملء الشاشة» (controls, then faded), magnified in full screen, the light theme
run --es open page/293 --es msize 1; sleep 25; shot mushaf-293
run --es open page/293 --es msize 2; sleep 20; shot zoom2-293
run --es open page/293 --es msize 1 --ez mfull true; sleep 14; shot full-293-a; sleep 6; shot full-293-b
adb shell input tap 540 1300; sleep 0.15; adb shell input tap 540 1300; sleep 2.5; shot full-293-double
adb shell input keyevent KEYCODE_BACK; sleep 2; adb shell input keyevent KEYCODE_BACK; sleep 2; shot after-back
adb logcat -d -b crash > shots/crash.txt 2>&1 || true
ls -la shots
