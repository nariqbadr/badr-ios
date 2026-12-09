set -x
P=com.bawazirquran.app
mkdir -p shots
adb root; sleep 3; adb shell input keyevent KEYCODE_HOME; sleep 3
adb install -r app.apk > shots/install.txt 2>&1
timeout 40 adb shell am start -W -n $P/.MainActivity --ez shot true --es lang ar --es open home > /dev/null; sleep 40
adb logcat -c
timeout 10 adb shell am force-stop $P; timeout 30 adb shell "am start -n $P/.MainActivity --ez shot true --es lang ar --es open live/md" > /dev/null; sleep 30
adb exec-out screencap -p > shots/80-live.png
# a tap on the picture: the controls
adb shell input tap 540 520; sleep 1.5; adb exec-out screencap -p > shots/81-controls.png
timeout 20 adb shell uiautomator dump /sdcard/u.xml >/dev/null; adb shell cat /sdcard/u.xml > shots/u.xml
B=$(python3 -c "
import re;s=open('shots/u.xml',encoding='utf-8').read()
m=re.search(r'content-desc=\"ملء الشاشة\"[^>]*bounds=\"\[(\d+),(\d+)\]\[(\d+),(\d+)\]', s)
print((int(m[1])+int(m[3]))//2, (int(m[2])+int(m[4]))//2) if m else print('')")
echo "full at $B" > shots/full.txt
adb shell input tap 947 767; sleep 4; adb exec-out screencap -p > shots/82-full.png
adb shell input tap 1200 540; sleep 1.5; adb exec-out screencap -p > shots/83-full-controls.png
adb shell input tap 2050 950; sleep 4; adb exec-out screencap -p > shots/85-pip-or-exit.png
adb shell input keyevent KEYCODE_BACK; sleep 3; adb exec-out screencap -p > shots/84-back.png
timeout 20 adb logcat -d | grep -E "FATAL EXCEPTION" -A12 > shots/crashes.txt
