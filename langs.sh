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
X="--ez shot true --es theme silver --es tj 1 --ez makkah true --es uname 'عبدالرحمن بدر'"
op() { adb shell am force-stop $P; timeout 40 adb shell "am start -W -n $P/.MainActivity $X --es lang $2 --es open '$1'" > /dev/null; }
op home ar; sleep 30
# the home page in each of the app's languages, then Arabic again (two shots each, a few seconds apart)
for l in ar en ur fa fr tr id ms ru bn hi; do
  op home $l; sleep 12
  adb exec-out screencap -p > shots/home-$l-1.png; sleep 3; adb exec-out screencap -p > shots/home-$l-2.png
done
timeout 20 adb logcat -d -b crash > shots/crash.txt 2>&1 || true
