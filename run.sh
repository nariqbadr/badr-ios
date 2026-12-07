set -x
P=com.bawazirquran.app
mkdir -p shots
adb root; sleep 3
adb shell settings put secure immersive_mode_confirmations confirmed; sleep 20; adb shell input keyevent KEYCODE_HOME; sleep 5
(adb logcat -v time > shots/logcat-live.txt 2>&1 &)
adb install -r app206.apk > shots/install206.txt 2>&1
timeout 40 adb shell am start -W -n $P/.MainActivity --ez shot true --es lang ar --es open home > /dev/null; sleep 50
timeout 15 adb shell am force-stop $P; timeout 40 adb shell "am start -W -n $P/.MainActivity --ez shot true --es lang ar --es open '#theme'" > /dev/null; sleep 16
timeout 25 adb exec-out screencap -p > shots/a206-theme.png; echo "after 206: $(adb get-state 2>&1)" >> shots/state.txt
adb install -r app.apk > shots/install208.txt 2>&1
timeout 15 adb shell am force-stop $P; timeout 40 adb shell "am start -W -n $P/.MainActivity --ez shot true --es lang ar --es open home" > /dev/null; sleep 30
timeout 15 adb shell am force-stop $P; timeout 40 adb shell "am start -W -n $P/.MainActivity --ez shot true --es lang ar --es open '#theme'" > /dev/null; sleep 16
timeout 25 adb exec-out screencap -p > shots/b208-theme.png; echo "after 208: $(adb get-state 2>&1)" >> shots/state.txt
sleep 5; cp /tmp/android-runner/*.log shots/ 2>/dev/null; ls /tmp/android-runner >> shots/state.txt 2>&1
