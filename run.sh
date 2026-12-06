set -x
P=com.bawazirquran.app
mkdir -p shots
adb root; sleep 3
adb shell settings put secure immersive_mode_confirmations confirmed; sleep 20; adb shell am broadcast -a android.intent.action.CLOSE_SYSTEM_DIALOGS; adb shell input keyevent KEYCODE_HOME; sleep 5
adb install -r app.apk > shots/install.txt 2>&1
timeout 40 adb shell am start -W -n $P/.MainActivity --ez shot true --es lang ar --es open home > /dev/null; sleep 50
for at in 2300 3300 4300; do
  timeout 15 adb shell am force-stop $P
  timeout 40 adb shell am start -W -n $P/.MainActivity --ez shot true --es lang ar --ei homeAt $at --es open home > /dev/null; sleep 22
  timeout 10 adb shell am broadcast -a android.intent.action.CLOSE_SYSTEM_DIALOGS >/dev/null
  timeout 25 adb exec-out screencap -p > shots/home-$at.png
done
timeout 20 adb logcat -d -b crash > shots/crash.txt 2>&1 || true
