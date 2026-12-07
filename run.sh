set -x
P=com.bawazirquran.app
mkdir -p shots
adb root; sleep 3
adb shell settings put secure immersive_mode_confirmations confirmed; sleep 20; adb shell am broadcast -a android.intent.action.CLOSE_SYSTEM_DIALOGS; adb shell input keyevent KEYCODE_HOME; sleep 5
adb install -r app.apk > shots/install.txt 2>&1
timeout 40 adb shell am start -W -n $P/.MainActivity --ez shot true --es lang ar --es open home > /dev/null; sleep 55
for th in dark; do WO="--es wonly custom";
  timeout 15 adb shell am force-stop $P
  adb shell rm -f /sdcard/Android/data/$P/files/wshot_*.png
  timeout 40 adb shell am start -W -n $P/.MainActivity --ez shot true --es lang ar --es theme $th $WO --es open wshots > /dev/null; sleep 60
  mkdir -p shots/w-$th; adb pull /sdcard/Android/data/$P/files/. shots/w-$th/ >/dev/null 2>&1
  timeout 25 adb exec-out screencap -p > shots/w-$th-screen.png
done
timeout 15 adb shell am force-stop $P
timeout 40 adb shell am start -W -n $P/.MainActivity --ez shot true --es lang ar --es open widgets > /dev/null; sleep 25
timeout 25 adb exec-out screencap -p > shots/tab-1.png
adb shell input swipe 540 1700 540 500 700; sleep 6; timeout 25 adb exec-out screencap -p > shots/tab-2.png
adb shell input tap 540 900; sleep 6; timeout 25 adb exec-out screencap -p > shots/tab-3.png
timeout 15 adb shell am force-stop $P
timeout 40 adb shell am start -W -n $P/.MainActivity --ez shot true --es lang ar --es open studio > /dev/null; sleep 30
timeout 25 adb exec-out screencap -p > shots/studio-1.png
adb shell input swipe 540 1800 540 700 600; sleep 6
timeout 25 adb exec-out screencap -p > shots/studio-2.png
adb shell input swipe 540 1800 540 700 600; sleep 6
timeout 25 adb exec-out screencap -p > shots/studio-3.png
timeout 20 adb logcat -d -b crash > shots/crash.txt 2>&1 || true
