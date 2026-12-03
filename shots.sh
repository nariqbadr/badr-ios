set -x
P=com.bawazirquran.app
mkdir -p shots
adb install -r app-debug.apk > shots/install.txt 2>&1
adb shell cmd locale set-app-locales $P --locales ar || true
run() { adb shell am force-stop $P; sleep 1; adb shell am start -W -n $P/.MainActivity --ez shot true "$@" > /dev/null; }
run; sleep 50
run --es theme dark --es open recitations; sleep 25
adb shell dumpsys window | grep -m1 mCurrentFocus > shots/focus.txt
for i in 1 2 3 4; do adb shell input swipe 540 1800 540 1000 600; sleep 3; adb exec-out screencap -p > shots/rec-$i.png; done
run --es theme dark --es open home; sleep 25
adb shell dumpsys window | grep -m1 mCurrentFocus >> shots/focus.txt
adb exec-out screencap -p > shots/home-0.png
for i in 1 2 3 4 5; do adb shell input swipe 540 1800 540 1000 600; sleep 3; adb exec-out screencap -p > shots/home-$i.png; done
