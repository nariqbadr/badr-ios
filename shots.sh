set -x
P=com.bawazirquran.app
mkdir -p shots
adb install -r app-debug.apk > shots/install.txt 2>&1
adb shell pm grant $P android.permission.POST_NOTIFICATIONS || true
adb shell cmd locale set-app-locales $P --locales ar || true
noanr() { for j in 1 2 3; do if adb shell dumpsys window windows | grep -qE "Application Not Responding|isn.t responding"; then adb shell am broadcast -a android.intent.action.CLOSE_SYSTEM_DIALOGS >/dev/null; sleep 2; fi; done; }
run() { adb shell am force-stop $P; sleep 1; adb shell am start -W -n $P/.MainActivity --ez shot true "$@" > /dev/null; }
run; sleep 60; noanr
for pg in 548 1 2 602 312 545 210; do
  run --es tj 1 --es theme parchment --es open page/$pg --es msize 1 --ez nomaint true; sleep 35; noanr
  adb exec-out screencap -p > shots/p$pg-light.png
done
run --es tj 1 --es theme dark --es open page/548 --es msize 1 --ez nomaint true; sleep 35; noanr
adb exec-out screencap -p > shots/p548-dark.png
run --es tj 1 --es theme dark --es open page/602 --es msize 1 --ez nomaint true; sleep 35; noanr
adb exec-out screencap -p > shots/p602-dark.png
run --es tj 1 --es theme parchment --es open page/548 --es msize 2 --ez nomaint true; sleep 35; noanr
adb exec-out screencap -p > shots/p548-zoom.png
adb logcat -d -b crash > shots/crash.txt 2>&1 || true
adb logcat -d | grep -iE "AndroidRuntime|FATAL|bawazir" | tail -80 > shots/log.txt || true
exit 0
