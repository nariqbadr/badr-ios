set -x
P=com.bawazirquran.app
mkdir -p shots
adb root; sleep 3
adb install -r app-debug.apk > shots/install.txt 2>&1
adb shell pm grant $P android.permission.POST_NOTIFICATIONS || true
adb shell appops set $P SCHEDULE_EXACT_ALARM deny
adb shell cmd locale set-app-locales $P --locales ar || true
run() { adb shell am force-stop $P; sleep 1; adb shell am start -W -n $P/.MainActivity --ez shot true "$@" > /dev/null; }
run; sleep 60
adb shell rm -rf /data/anr/*
adb logcat -c
run --es theme dark --es open "'#prayer'"; sleep 30
adb exec-out screencap -p > shots/settings-1.png
adb logcat -d | grep -E "ANR in|Reason:|Input dispatching timed out" | head -10 > shots/anr.txt
adb shell ls -la /data/anr/ >> shots/anr.txt
for f in $(adb shell ls /data/anr/ | tr -d '\r'); do adb shell cat /data/anr/$f > shots/trace-$f.txt; done
# the same sheet a second time (warm)
run --es theme dark --es open "'#prayer'"; sleep 30
adb exec-out screencap -p > shots/settings-2.png
adb logcat -d | grep -E "ANR in" | head -5 >> shots/anr.txt
# opening the sheet from the prayer tab by tapping is not scripted; the home screen for comparison
run --es theme dark; sleep 30; adb exec-out screencap -p > shots/home.png
adb logcat -d | grep -E "ANR in" | head -5 >> shots/anr.txt
