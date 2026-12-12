set -x
P=com.bawazirquran.app
mkdir -p shots
adb root; sleep 3; adb logcat -P "" 2>/dev/null || true
adb shell settings put secure immersive_mode_confirmations confirmed; sleep 20; adb shell am broadcast -a android.intent.action.CLOSE_SYSTEM_DIALOGS; adb shell input keyevent KEYCODE_HOME; sleep 5
adb shell svc wifi enable; adb shell svc data enable
for i in $(seq 1 60); do adb shell "echo | toybox nc -w 4 bawazirquran.com 443" >/dev/null 2>&1 && { echo "net ok $i" > shots/net.txt; break; }; [ $i = 20 ] && { adb shell svc wifi disable; sleep 3; adb shell svc wifi enable; }; sleep 8; done
adb install -r app.apk > shots/install.txt 2>&1
adb shell settings put global sysui_demo_allowed 1
adb shell am broadcast -a com.android.systemui.demo -e command enter
adb shell am broadcast -a com.android.systemui.demo -e command clock -e hhmm 0941
adb shell am broadcast -a com.android.systemui.demo -e command battery -e level 100 -e plugged false
adb shell am broadcast -a com.android.systemui.demo -e command network -e wifi show -e level 4
adb shell am broadcast -a com.android.systemui.demo -e command notifications -e visible false
op() { adb shell am force-stop $P; timeout 40 adb shell "am start -W -n $P/.MainActivity --ez shot true --ez makkah true --es lang ar --es theme $2 --es open '$1'" > /dev/null; }
op home azure; sleep 30
for t in azure nightblue; do
  op home $t; sleep 12; adb exec-out screencap -p > shots/home-$t.png
  op theme $t; sleep 6; adb shell input swipe 540 1900 540 700 600; sleep 3; adb exec-out screencap -p > shots/themes-$t.png
  op "page/50" $t; sleep 8; adb exec-out screencap -p > shots/mushaf-$t.png
  op intro $t; sleep 1.2; adb exec-out screencap -p > shots/intro1-$t.png; sleep 1.3; adb exec-out screencap -p > shots/intro2-$t.png
done
timeout 20 adb logcat -d -b crash > shots/crash.txt 2>&1 || true
