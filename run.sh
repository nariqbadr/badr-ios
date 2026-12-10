set -x
P=com.bawazirquran.app
mkdir -p shots
adb root; sleep 3
adb shell settings put secure immersive_mode_confirmations confirmed; sleep 20; adb shell am broadcast -a android.intent.action.CLOSE_SYSTEM_DIALOGS; adb shell input keyevent KEYCODE_HOME; sleep 5
for i in 1 2 3 4 5 6; do adb shell ping -c1 -W3 8.8.8.8 >/dev/null 2>&1 && break; sleep 10; done
adb install -r app.apk > shots/install.txt 2>&1
which ffmpeg >/dev/null || (sudo apt-get update -qq && sudo apt-get install -y -qq ffmpeg >/dev/null 2>&1)
tapt() { adb shell uiautomator dump /sdcard/u.xml >/dev/null 2>&1; adb shell cat /sdcard/u.xml > shots/last.xml; b=$(grep -o "<node[^>]*text=\"$1\"[^>]*>" shots/last.xml | head -1 | grep -o 'bounds="[^"]*"' | grep -o '[0-9]*' | tr '\n' ' '); echo "tap $1: $b" >> shots/taps.txt; set -- $b; [ -n "$4" ] && adb shell input tap $(( ($1+$3)/2 )) $(( ($2+$4)/2 )); }
shot() { timeout 25 adb exec-out screencap -p > shots/$1.png; }
MK='22|1|2|emerald|fade|بدر بن محمد'
# 1) the design maker with Sheikh Badr's own recitation and ayahs he did not recite (Hajj 1–2): it moves to his ayahs
adb logcat -c
timeout 40 adb shell "am start -W -n $P/.MainActivity --ez shot true --es lang ar --es open makerimage --es mk '$MK'" > /dev/null
sleep 25; shot A-maker; adb shell input keyevent KEYCODE_BACK; sleep 2; shot A-maker2
# the «من» and «إلى» sheets: only his ayahs
adb shell input tap 800 1740; sleep 3; shot A-from; adb shell input keyevent KEYCODE_BACK; sleep 2
tapt "إلى"; sleep 3; shot A-to; adb shell input keyevent KEYCODE_BACK; sleep 2
# 2) the surahs: only his
adb shell uiautomator dump /sdcard/u.xml >/dev/null 2>&1; adb shell cat /sdcard/u.xml > shots/maker.xml
tapt "سورة الحج"; sleep 3; shot A-surah
adb logcat -d | grep -E "BZMK" | tail -5 > shots/maker.txt
timeout 20 adb logcat -d -b crash > shots/crash.txt 2>&1 || true
