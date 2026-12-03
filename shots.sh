set -x
P=com.bawazirquran.app
mkdir -p shots
adb install -r app-debug.apk > shots/install.txt 2>&1
grant() { for perm in ACCESS_FINE_LOCATION ACCESS_COARSE_LOCATION POST_NOTIFICATIONS; do adb shell pm grant $P android.permission.$perm || true; done; }
grant
noanr() { for i in 1 2 3; do if adb shell dumpsys window windows | grep -q "Application Not Responding"; then adb shell input keyevent KEYCODE_BACK; sleep 6; fi; done; }
shot() { noanr $1; adb exec-out screencap -p > "shots/$1.png"; }
run() { adb shell am force-stop $P; sleep 1; adb shell am start -W -n $P/.MainActivity --ez shot true "$@" > /dev/null; }
state() { { echo "== $1"; adb shell dumpsys activity services $P/.prayer.AdhanService | grep -E "ServiceRecord|isForeground" ; adb shell dumpsys audio | grep -E "USAGE_ALARM|state:started" | head -5; adb shell dumpsys power | grep -E "mWakefulness=" ; } >> shots/adhan.txt; }
adb shell cmd locale set-app-locales $P --locales ar || true
run --es tj 1; sleep 45
# the adhan: plays, then the first press of the power button stops it
adb shell input keyevent KEYCODE_WAKEUP; adb shell wm dismiss-keyguard || true
run --es adhantest dhuhr; sleep 25; state "playing (before the press)"; shot adhan-playing
adb shell input keyevent KEYCODE_POWER; sleep 4; state "after ONE press of the power button"
adb shell input keyevent KEYCODE_WAKEUP; sleep 3; adb shell wm dismiss-keyguard || true; sleep 2
# again, and a volume press must NOT stop it (only the power button does)
run --es adhantest dhuhr; sleep 25; adb shell input keyevent KEYCODE_VOLUME_DOWN; sleep 3; state "after a volume press (should still play)"
adb shell input keyevent KEYCODE_POWER; sleep 4; state "after the power button"
adb shell input keyevent KEYCODE_WAKEUP; sleep 3; adb shell wm dismiss-keyguard || true
for pg in 1 15 44 426; do run --es tj 1 --es open page/$pg --es msize 1; sleep 22; shot tj-$pg-z1; done
adb logcat -d | grep -iE "AdhanService|MediaPlayer|badr:adhan" | tail -40 > shots/adhan-log.txt || true
adb logcat -d -b crash > shots/crash.txt 2>&1 || true
ls -la shots
