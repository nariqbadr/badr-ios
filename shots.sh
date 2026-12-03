set -x
P=com.bawazirquran.app
mkdir -p shots
adb root; sleep 3
adb install -r app-debug.apk > shots/install.txt 2>&1
adb shell pm grant $P android.permission.POST_NOTIFICATIONS || true
adb shell settings put global hide_error_dialogs 1 || true
adb shell rm -rf /data/anr/* || true
shot() { adb exec-out screencap -p > "shots/$1.png"; }
run() { adb shell am force-stop $P; sleep 1; adb shell am start -W -n $P/.MainActivity --ez shot true "$@" > /dev/null; }
run --es lang ar --es theme light; sleep 40
# language switches at a cold start, with and without the community's sample answers
for l in en ar en ur en ar ru ar; do run --es lang $l --es theme light --es open community; sleep 16; shot live-$l-$RANDOM; done
for l in en ar en ur; do run --ez cmdemo true --es lang $l --es theme light --es open cm/feed; sleep 16; shot demo-$l-$RANDOM; done
adb logcat -d | grep -iE "ANR in|am_anr" > shots/anr.txt 2>&1 || true
adb shell ls -la /data/anr > shots/anr-ls.txt 2>&1 || true
for f in $(adb shell ls /data/anr 2>/dev/null | tr -d '\r'); do adb shell cat /data/anr/$f > shots/anr-$f.txt 2>&1; done
adb logcat -d -b crash > shots/crash.txt 2>&1 || true
ls -la shots
