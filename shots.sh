set -x
P=com.bawazirquran.app
mkdir -p shots
adb install -r app-debug.apk > shots/install.txt 2>&1
adb shell cmd locale set-app-locales $P --locales ar || true
noanr() { for i in 1 2 3; do if adb shell dumpsys window windows | grep -q "Application Not Responding"; then adb shell input keyevent KEYCODE_BACK; sleep 4; fi; done; }
run() { adb shell am force-stop $P; sleep 1; adb shell am start -W -n $P/.MainActivity --ez shot true "$@" > /dev/null; }
run; sleep 50; noanr
run --es theme dark; sleep 25; noanr
for i in 1 2 3 4 5 6; do adb exec-out screencap -p > shots/home-$i.png; adb shell input swipe 540 1700 540 900 500; sleep 3; done
run --es theme dark --es open recitations; sleep 25; noanr; adb exec-out screencap -p > shots/recitations.png
