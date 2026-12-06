set -x
P=com.bawazirquran.app
mkdir -p shots
adb root; sleep 3
adb shell settings put secure immersive_mode_confirmations confirmed; sleep 20; adb shell am broadcast -a android.intent.action.CLOSE_SYSTEM_DIALOGS; adb shell input keyevent KEYCODE_HOME; sleep 5
adb install -r app.apk > shots/install.txt 2>&1
timeout 40 adb shell am start -W -n $P/.MainActivity --ez shot true --es lang ar --es open home > /dev/null; sleep 45
for tj in true false; do
  timeout 15 adb shell am force-stop $P
  timeout 40 adb shell am start -W -n $P/.MainActivity --ez shot true --es lang ar --es theme dark --es tj $tj --es msize 1 --es open "page/517" > /dev/null; sleep 15
  timeout 10 adb shell am broadcast -a android.intent.action.CLOSE_SYSTEM_DIALOGS >/dev/null
  adb shell dumpsys gfxinfo $P reset > /dev/null
  adb shell "screenrecord --time-limit 22 /sdcard/flip.mp4" &
  sleep 2
  for k in 1 2 3 4 5 6; do adb shell input swipe 200 1200 900 1200 220; sleep 3; done
  wait; sleep 2
  adb pull /sdcard/flip.mp4 shots/flip-$tj.mp4
  adb shell dumpsys gfxinfo $P > shots/gfx-$tj.txt
  timeout 20 adb exec-out screencap -p > "shots/flip-$tj-end.png"
done
timeout 20 adb logcat -d -b crash > shots/crash.txt 2>&1 || true
