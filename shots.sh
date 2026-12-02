set -x
P=com.bawazirquran.app
mkdir -p shots
adb root || true; sleep 3
adb install -r app-debug.apk > shots/install.txt 2>&1
for perm in ACCESS_FINE_LOCATION ACCESS_COARSE_LOCATION POST_NOTIFICATIONS; do adb shell pm grant $P android.permission.$perm || true; done
shot() { adb exec-out screencap -p > "shots/$1.png"; adb shell dumpsys window windows | grep -iE "Application Not Responding|mCurrentFocus" >> shots/focus.txt; echo "== $1" >> shots/focus.txt; adb logcat -d | grep -E "ANR in|Reason:|Skipped [0-9]+ frames|BZ" | tail -20 > "shots/log-$1.txt"; }
close() { adb shell am broadcast -a android.intent.action.CLOSE_SYSTEM_DIALOGS >/dev/null 2>&1; adb shell input keyevent KEYCODE_BACK; }
run() { adb shell am force-stop $P; sleep 1; adb logcat -c; adb shell am start -W -n $P/.MainActivity --ez shot true "$@" > "shots/start-$(echo $@ | tr -c 'a-z0-9' _).txt"; }
# a first launch to fetch the site's data
run; sleep 40; shot home
run --es open page/293; sleep 20; shot fit-293
run --es open page/293 --es msize 2; sleep 22; shot zoom2-293
run --es open page/293 --es msize 3; sleep 18; shot zoom3-293
run --es open page/293 --es msize 2 --ez mfull true; sleep 16; shot full-zoom2-293
run --es open prayer; sleep 20; shot prayer-a
adb shell input swipe 540 1700 540 500 400; sleep 2; shot prayer-b
adb shell input swipe 540 1700 540 500 400; sleep 2; shot prayer-c
adb logcat -d -b crash > shots/crash.txt 2>&1 || true
adb pull /data/anr shots/anr || true
ls -la shots shots/anr
