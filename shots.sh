set -x
P=com.bawazirquran.app
mkdir -p shots
adb install -r app-debug.apk > shots/install.txt 2>&1
for perm in ACCESS_FINE_LOCATION ACCESS_COARSE_LOCATION POST_NOTIFICATIONS; do adb shell pm grant $P android.permission.$perm || true; done
shot() { adb exec-out screencap -p > "shots/$1.png"; }
run() { adb shell am force-stop $P; adb shell am start -W -n $P/.MainActivity --ez shot true "$@" > /dev/null; }
# a first launch to fetch the site's data
run; sleep 40
# the mushaf as it is, then «ملء الشاشة» (controls shown, then faded away)
run --es open page/591; sleep 25; shot mushaf-591
run --es open page/591 --ez mfull true; sleep 12; shot full-591-a; sleep 6; shot full-591-b
# a tap shows the controls again
adb shell input tap 540 1500; sleep 1.5; shot full-591-tap
# Back leaves «ملء الشاشة»
adb shell input keyevent KEYCODE_BACK; sleep 2; shot full-591-back
adb logcat -d -b crash > shots/crash.txt 2>&1 || true
ls -la shots
