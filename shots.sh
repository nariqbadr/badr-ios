set -x
P=com.bawazirquran.app
mkdir -p shots
adb install -r app-debug.apk > shots/install.txt 2>&1
adb shell pm grant $P android.permission.POST_NOTIFICATIONS || true
adb shell appops set $P SCHEDULE_EXACT_ALARM deny
adb shell cmd locale set-app-locales $P --locales ar || true
noanr() { for i in 1 2 3; do if adb shell dumpsys window windows | grep -q "Application Not Responding"; then adb shell input keyevent KEYCODE_BACK; sleep 4; fi; done; }
run() { adb shell am force-stop $P; sleep 1; adb shell am start -W -n $P/.MainActivity --ez shot true "$@" > /dev/null; }
run; sleep 50; noanr
for th in dark parchment; do
  run --es theme $th --ez exactask true; sleep 14; noanr; adb exec-out screencap -p > shots/ask-$th.png
  run --es theme $th --es open "#prayer"; sleep 14; noanr; adb exec-out screencap -p > shots/settings-$th.png
done
adb logcat -d -b crash > shots/crash.txt 2>&1 || true
