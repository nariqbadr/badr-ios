set -x
P=com.bawazirquran.app
mkdir -p shots
adb install -r app-debug.apk > shots/install.txt 2>&1
adb shell pm grant $P android.permission.POST_NOTIFICATIONS || true
adb shell appops set $P SCHEDULE_EXACT_ALARM allow
adb shell settings put system screen_off_timeout 600000
adb shell cmd locale set-app-locales $P --locales ar || true
run() { adb shell am force-stop $P; sleep 1; adb shell am start -W -n $P/.MainActivity --ez shot true "$@" > /dev/null; }
run; sleep 50
# the iqama's notification: «لإيقاف الإقامة»
run --ei adhanin 20 --es alarmkind iqama --es alarmkey dhuhr; sleep 5
adb shell input keyevent KEYCODE_HOME; sleep 22
adb shell cmd statusbar expand-notifications; sleep 3
adb exec-out screencap -p > shots/iq-0.png
adb shell dumpsys notification --noredact | grep -A40 "pkg=$P" | grep -E "NotificationRecord|android.text=|android.title=|channel=" | head -30 > shots/iq-notes.txt; adb logcat -d | grep -iE "AdhanService|AdhanReceiver|iqama" | tail -15 >> shots/iq-notes.txt
sleep 8; adb exec-out screencap -p > shots/iq-1.png
adb shell cmd statusbar collapse
exit 0
