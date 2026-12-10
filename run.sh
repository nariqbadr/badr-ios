set -x
P=com.bawazirquran.app
mkdir -p shots
adb root; sleep 3
adb shell settings put secure immersive_mode_confirmations confirmed; sleep 20; adb shell am broadcast -a android.intent.action.CLOSE_SYSTEM_DIALOGS; adb shell input keyevent KEYCODE_HOME; sleep 5
adb install -r app.apk > shots/install.txt 2>&1
adb shell rm -rf /data/anr/*
# a person's first launch, then normal launches, then the share — screenshots along the way
timeout 40 adb shell am start -W -n $P/.MainActivity > shots/start1.txt; for i in 1 2 3 4 5 6; do sleep 10; timeout 25 adb exec-out screencap -p > shots/A-first-$i.png; done
timeout 15 adb shell am force-stop $P
timeout 40 adb shell am start -W -n $P/.MainActivity > shots/start2.txt; for i in 1 2 3; do sleep 10; timeout 25 adb exec-out screencap -p > shots/A-second-$i.png; done
timeout 15 adb shell am force-stop $P
timeout 40 adb shell "am start -W -n $P/.MainActivity --ez shot true --es lang ar --es open home --es sharetest 'app'" > /dev/null; for i in 1 2 3 4; do sleep 8; timeout 25 adb exec-out screencap -p > shots/A-share-$i.png; done
adb shell ls -la /data/anr > shots/anr-list.txt 2>&1
for f in $(adb shell ls /data/anr 2>/dev/null); do adb shell cat /data/anr/$f | head -400 > shots/anr-$f.txt; done
adb logcat -d -v brief | grep -E "ANR in|Input dispatching timed out|$P" | grep -iE "anr|timed out|not responding" | head -40 > shots/anr-log.txt
timeout 20 adb logcat -d -b crash > shots/crash.txt 2>&1 || true
