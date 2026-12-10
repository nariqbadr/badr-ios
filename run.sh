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
MK='22|73|74|emerald|fade|بدر بن محمد'
# «فيديو», then «إيقاف» while it is made: it stops; then «فيديو» again: made to the end
adb logcat -c
timeout 40 adb shell "am start -W -n $P/.MainActivity --ez shot true --es lang ar --es open makervideo --es mk '$MK'" > /dev/null
t=0; while [ $t -lt 200 ]; do sleep 5; t=$((t+5)); adb logcat -d -s BZMK | grep -q "gpu frame 120/" && break; done
shot S-1-making; tapt "إيقاف"; sleep 4; shot S-2-stopped; sleep 15; shot S-3-later
adb logcat -d -s BZMK | tail -3 > shots/maker.txt; echo ---- >> shots/maker.txt
adb logcat -c; tapt "فيديو"
t=0; while [ $t -lt 600 ]; do sleep 10; t=$((t+10)); [ $t -eq 30 ] && shot S-4-again; adb logcat -d -s BZMK | grep -qE "video done|video failed" && break; done
echo "after ${t}s" >> shots/maker.txt; adb logcat -d -s BZMK:* AndroidRuntime:E | grep -vE "gpu frame [0-9]*[1-9]0/" | tail -6 >> shots/maker.txt
shot S-5-done
timeout 20 adb logcat -d -b crash > shots/crash.txt 2>&1 || true
