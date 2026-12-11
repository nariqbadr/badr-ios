set -x
P=com.bawazirquran.app
mkdir -p shots
adb root; sleep 3
adb shell settings put secure immersive_mode_confirmations confirmed; sleep 20; adb shell am broadcast -a android.intent.action.CLOSE_SYSTEM_DIALOGS; adb shell input keyevent KEYCODE_HOME; sleep 5
for i in 1 2 3 4 5 6; do adb shell ping -c1 -W3 8.8.8.8 >/dev/null 2>&1 && break; sleep 10; done
adb install -r app.apk > shots/install.txt 2>&1
X="--ez shot true --es lang ar --es theme silver --es tj 1"
adb shell am force-stop $P; timeout 40 adb shell "am start -W -n $P/.MainActivity $X --es open 'readplay/track-mx93da4hxj9j/360'" > /dev/null; sleep 14
adb shell screenrecord --time-limit 8 --bit-rate 12000000 /sdcard/r.mp4; adb pull /sdcard/r.mp4 shots/R-read-tj.mp4
adb shell am force-stop $P; timeout 40 adb shell "am start -W -n $P/.MainActivity --ez shot true --es lang ar --es theme light --es tj 1 --es open 'readplay/track-mx93da4hxj9j/360'" > /dev/null; sleep 14
adb shell screenrecord --time-limit 4 --bit-rate 12000000 /sdcard/r2.mp4; adb pull /sdcard/r2.mp4 shots/R-read-tj-light.mp4
timeout 20 adb logcat -d -b crash > shots/crash.txt 2>&1 || true
