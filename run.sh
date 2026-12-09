set -x
P=com.bawazirquran.app
mkdir -p shots
adb root; sleep 3
adb shell settings put secure immersive_mode_confirmations confirmed
adb shell input keyevent KEYCODE_HOME; sleep 3
adb install -r app.apk > shots/install.txt 2>&1
adb shell pm grant $P android.permission.POST_NOTIFICATIONS 2>/dev/null
timeout 40 adb shell am start -W -n $P/.MainActivity --ez shot true --es lang ar --es open home > /dev/null; sleep 45
adb exec-out screencap -p > shots/90-home.png
adb logcat -c
timeout 10 adb shell am force-stop $P; timeout 30 adb shell "am start -n $P/.MainActivity --ez shot true --es lang ar --es open live/mk" > /dev/null; sleep 30
adb exec-out screencap -p > shots/91-live-mk.png
adb shell input tap 540 520; sleep 1.2; adb exec-out screencap -p > shots/92-controls.png
adb shell input tap 540 520; sleep 0.8; adb shell input tap 947 767; sleep 5; adb exec-out screencap -p > shots/93-full.png
adb shell input keyevent KEYCODE_BACK; sleep 4; adb exec-out screencap -p > shots/94-back.png
# the floating window: controls, then its button (left of full screen)
adb shell input tap 540 520; sleep 0.8; adb shell input tap 820 767; sleep 5; adb exec-out screencap -p > shots/95-pip.png
adb shell input keyevent KEYCODE_HOME; sleep 4; adb exec-out screencap -p > shots/96-pip-home.png
timeout 20 adb logcat -d | grep -E "FATAL EXCEPTION" -A15 > shots/crashes.txt
