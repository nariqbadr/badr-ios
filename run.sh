set -x
P=com.bawazirquran.app
mkdir -p shots
adb root; sleep 3; adb shell input keyevent KEYCODE_HOME; sleep 3
adb install -r app.apk > shots/install.txt 2>&1
adb shell pm grant $P android.permission.POST_NOTIFICATIONS 2>/dev/null
timeout 40 adb shell am start -W -n $P/.MainActivity --ez shot true --es lang ar --es open home > /dev/null; sleep 45
adb logcat -c
shot() { n=$1; o=$2; timeout 10 adb shell am force-stop $P; timeout 30 adb shell "am start -n $P/.MainActivity --ez shot true --es lang ar --es open '$o'" > /dev/null; sleep ${3:-25}; timeout 20 adb exec-out screencap -p > shots/$n.png; }
shot 70-home home 30
shot 71-live-mk live/mk 30
shot 72-live-md live/md 30
sleep 10; adb exec-out screencap -p > shots/73-live-md-later.png
timeout 20 adb logcat -d | grep -iE "FATAL EXCEPTION|ExoPlayer|PlaybackException|aloula|globecast" -A3 | head -80 > shots/live-log.txt
