set -x
P=com.bawazirquran.app
mkdir -p shots
adb root; sleep 3
adb shell settings put secure immersive_mode_confirmations confirmed; sleep 20; adb shell am broadcast -a android.intent.action.CLOSE_SYSTEM_DIALOGS; adb shell input keyevent KEYCODE_HOME; sleep 5
adb install -r app.apk > shots/install.txt 2>&1
adb shell wm size > shots/size.txt
timeout 40 adb shell am start -W -n $P/.MainActivity > /dev/null; sleep 25
timeout 15 adb shell input keyevent KEYCODE_HOME; sleep 3
# the post link, as a person taps it in WhatsApp
timeout 40 adb shell am start -W -a android.intent.action.VIEW -d https://bawazirquran.com/community/p/103 $P > shots/start.txt; sleep 15
timeout 25 adb exec-out screencap -p > shots/P-1.png
adb shell uiautomator dump /sdcard/u.xml >/dev/null 2>&1; adb shell cat /sdcard/u.xml > shots/P-1.xml
sleep 10; timeout 25 adb exec-out screencap -p > shots/P-2.png
adb shell uiautomator dump /sdcard/u.xml >/dev/null 2>&1; adb shell cat /sdcard/u.xml > shots/P-2.xml
timeout 20 adb logcat -d -b crash > shots/crash.txt 2>&1 || true
