set -x
P=com.bawazirquran.app
mkdir -p shots
adb install -r app-debug.apk > shots/install.txt 2>&1
adb shell cmd locale set-app-locales $P --locales ar || true
run() { adb shell am force-stop $P; sleep 1; adb shell am start -W -n $P/.MainActivity --ez shot true "$@" > /dev/null; }
run; sleep 50
adb exec-out screencap -p > shots/first.png
# What's New: the new recitations picked by themselves
run --es theme dark --es open whatsnew; sleep 30
adb exec-out screencap -p > shots/wn-0.png
adb logcat -d -b crash > shots/crash.txt; adb logcat -d | grep -E 'AndroidRuntime|FATAL|bawazir' | tail -80 > shots/log.txt
for i in 1 2; do adb shell input swipe 540 1700 540 900 600; sleep 3; adb exec-out screencap -p > shots/wn-$i.png; done
# the iqama's notification: «لإيقاف الإقامة»
run --ei adhanin 12 --es alarmkind iqama --es alarmkey dhuhr; sleep 6
adb shell input keyevent KEYCODE_HOME; sleep 14
adb shell cmd statusbar expand-notifications; sleep 3
adb exec-out screencap -p > shots/iq-0.png
adb shell dumpsys notification --noredact | grep -E "android.text=|android.title=" | head -20 > shots/iq-notes.txt
sleep 8; adb exec-out screencap -p > shots/iq-1.png
adb shell cmd statusbar collapse
exit 0
