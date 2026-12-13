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
go() { timeout 40 adb shell "am start -W -n $P/.MainActivity --ez shot true --ez makkah true --es lang ar --es theme silver --es open '$1'" > /dev/null; }
# 1) a first, ordinary opening (the intro), then the look «سماوي» written into the app's settings
adb shell am force-stop $P; adb shell am start -n $P/.MainActivity >/dev/null; sleep 25; adb shell input keyevent KEYCODE_HOME; sleep 3; adb shell am force-stop $P
adb shell "run-as $P cat shared_prefs/badr.xml" > shots/prefs0.xml 2>&1 || adb shell "cat /data/data/$P/shared_prefs/badr.xml" > shots/prefs0.xml
python3 - <<'P'
s=open('shots/prefs0.xml',encoding='utf8').read()
import re
s=re.sub(r'\s*<string name="theme">[^<]*</string>','',s)
s=s.replace('<map>','<map>\n    <string name="theme">azure</string>',1)
open('shots/prefs1.xml','w',encoding='utf8').write(s)
P
adb push shots/prefs1.xml /data/local/tmp/badr.xml >/dev/null; adb shell "cp /data/local/tmp/badr.xml /data/data/$P/shared_prefs/badr.xml; chmod 660 /data/data/$P/shared_prefs/badr.xml; chown \$(stat -c %u:%g /data/data/$P) /data/data/$P/shared_prefs/badr.xml"
# 2) opened in «سماوي» (still the dark opening: the colour is kept for the next time), then left
adb shell am start -n $P/.MainActivity >/dev/null; sleep 20; adb exec-out screencap -p > shots/s1.png; adb shell input keyevent KEYCODE_HOME; sleep 3; adb shell am force-stop $P; sleep 2
# 3) the next opening, filmed
adb shell "screenrecord --time-limit 6 /sdcard/open.mp4" & sleep 1; adb shell am start -n $P/.MainActivity >/dev/null; sleep 7; adb pull /sdcard/open.mp4 shots/open.mp4 >/dev/null
adb shell "cat /data/data/$P/shared_prefs/badr.xml" | grep -o '<string name="theme">[^<]*' > shots/theme.txt
timeout 20 adb logcat -d -b crash > shots/crash.txt 2>&1 || true
