set -x
P=com.bawazirquran.app
mkdir -p shots
adb install -r app-debug.apk > shots/install.txt 2>&1
noanr() { for i in 1 2 3; do if adb shell dumpsys window windows | grep -q "Application Not Responding"; then adb shell input keyevent KEYCODE_BACK; sleep 4; fi; done; }
run() { adb shell am force-stop $P; sleep 1; adb shell am start -W -n $P/.MainActivity --ez shot true "$@" > /dev/null; }
run; sleep 45; noanr
run --es tj 1 --es theme dark --es open page/7 --es msize 1 --ei mplay 40; sleep 16; noanr
adb exec-out screencap -p > shots/p7-dark-read.png
run --es tj 1 --es theme parchment --es open page/7 --es msize 1 --ei mplay 40; sleep 16; noanr
adb exec-out screencap -p > shots/p7-light-read.png
adb logcat -d -b crash > shots/crash.txt 2>&1 || true
