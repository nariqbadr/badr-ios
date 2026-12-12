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
op() { adb shell am force-stop $P; timeout 40 adb shell "am start -W -n $P/.MainActivity --ez shot true --ez makkah true --es lang ar --es theme silver --es open '$1'" > /dev/null; }
op home; sleep 25
op makervideo; sleep 20; adb exec-out screencap -p > shots/mk-1.png
adb shell wm size > shots/size.txt
# the tab «شكل النص», then down through its settings as a person would
adb exec-out uiautomator dump /dev/tty > shots/ui.xml 2>/dev/null || true
for n in 2 3 4; do adb shell input swipe 540 2000 540 1300 600; sleep 2; adb exec-out screencap -p > shots/mk-$n.png; done
adb shell input swipe 540 1300 540 2000 600; sleep 2; adb exec-out screencap -p > shots/mk-5.png
timeout 20 adb logcat -d -b crash > shots/crash.txt 2>&1 || true
