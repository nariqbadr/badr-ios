set -x
P=com.bawazirquran.app
mkdir -p shots
adb install -r app-debug.apk > shots/install.txt 2>&1
adb shell pm grant $P android.permission.POST_NOTIFICATIONS || true
adb shell cmd locale set-app-locales $P --locales ar || true
noanr() { for i in 1 2 3; do if adb shell dumpsys window windows | grep -qE "Application Not Responding|isn.t responding"; then adb shell am broadcast -a android.intent.action.CLOSE_SYSTEM_DIALOGS >/dev/null; adb shell input keyevent KEYCODE_BACK; sleep 3; fi; done; }
run() { adb shell am force-stop $P; sleep 1; adb shell am start -W -n $P/.MainActivity --ez shot true "$@" > /dev/null; }
run; sleep 60; noanr
run --es theme dark --es open whatsnew --es wx "3,24"; sleep 30; noanr
adb exec-out screencap -p > shots/wn-0.png
for i in 1 2 3 4 5 6 7 8 9; do adb shell input swipe 540 1900 540 700 700; sleep 3; noanr; adb exec-out screencap -p > shots/wn-$i.png; done
adb logcat -d -b crash > shots/crash.txt
run --es theme light --es open whatsnew; sleep 25; noanr
adb exec-out screencap -p > shots/wnl-0.png
adb shell input swipe 540 1900 540 700 700; sleep 3; adb exec-out screencap -p > shots/wnl-1.png
exit 0
