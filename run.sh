set -x
P=com.bawazirquran.app
mkdir -p shots
adb root; sleep 3
adb shell settings put secure immersive_mode_confirmations confirmed; sleep 10; adb shell input keyevent KEYCODE_HOME; sleep 3
adb install -r app.apk > shots/install.txt 2>&1
adb shell pm grant $P android.permission.POST_NOTIFICATIONS 2>/dev/null
adb shell pm grant $P android.permission.ACCESS_FINE_LOCATION 2>/dev/null
timeout 40 adb shell am start -W -n $P/.MainActivity --ez shot true --es lang ar --es open home > /dev/null; sleep 45
adb logcat -c
shot() { n=$1; o=$2; timeout 10 adb shell am force-stop $P; timeout 30 adb shell "am start -n $P/.MainActivity --ez shot true --es lang ar --es open '$o'" > /dev/null; sleep ${3:-10}; timeout 20 adb exec-out screencap -p > shots/$n.png; }
# «قراءة الكل»: pressed, then the sheet opened again after the app is closed — nothing new must be left
shot 40-notices-before '#notices' 12
timeout 20 adb shell uiautomator dump /sdcard/u.xml >/dev/null; adb shell cat /sdcard/u.xml > shots/u.xml
B=$(python3 -c "
import re;s=open('shots/u.xml',encoding='utf-8').read()
m=re.search(r'text=\"قراءة الكل\"[^>]*bounds=\"\[(\d+),(\d+)\]\[(\d+),(\d+)\]', s) or re.search(r'bounds=\"\[(\d+),(\d+)\]\[(\d+),(\d+)\]\"[^>]*text=\"قراءة الكل\"', s)
print((int(m[1])+int(m[3]))//2, (int(m[2])+int(m[4]))//2) if m else print('')")
echo "button at $B" > shots/readall.txt
[ -n "$B" ] && adb shell input tap $B; sleep 3; adb exec-out screencap -p > shots/41-notices-tapped.png
shot 42-notices-again '#notices' 12
i=50
for o in '#theme' '#wird' widgets studio kahf haram live/mk imams/mk player watch fadail friday makerimage readtrack mosques drawer; do
  shot "$i-$(echo $o | tr '/#' '__')" "$o"; i=$((i+1))
done
timeout 20 adb logcat -d | grep -E "FATAL EXCEPTION|ANR in|AndroidRuntime" -A12 > shots/crashes.txt
