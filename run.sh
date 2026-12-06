set -x
P=com.bawazirquran.app
mkdir -p shots
adb root; sleep 3
adb shell settings put secure immersive_mode_confirmations confirmed; sleep 20; adb shell am broadcast -a android.intent.action.CLOSE_SYSTEM_DIALOGS; adb shell input keyevent KEYCODE_HOME; sleep 5
adb install -r app.apk > shots/install.txt 2>&1
timeout 40 adb shell am start -W -n $P/.MainActivity --ez shot true --es lang ar --es open home > /dev/null; sleep 50
timeout 10 adb shell am broadcast -a android.intent.action.CLOSE_SYSTEM_DIALOGS >/dev/null
for k in 1 2 3 4; do timeout 15 adb shell input swipe 540 1700 540 1000 700; sleep 4; timeout 25 adb exec-out screencap -p > shots/home-$k.png; done
timeout 20 adb logcat -d -b crash > shots/crash.txt 2>&1 || true
