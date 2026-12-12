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
op home; sleep 35
timeout 30 adb shell uiautomator dump /sdcard/u.xml >/dev/null 2>&1; timeout 20 adb pull /sdcard/u.xml shots/u.xml >/dev/null 2>&1
read X Y <<< $(python3 - <<'P'
import re,os
t=open('shots/u.xml',encoding='utf8').read() if os.path.exists('shots/u.xml') else ''
def ctr(b): a=list(map(int,re.findall(r'\d+',b))); return (a[0]+a[2])//2,(a[1]+a[3])//2
snd=[ctr(b) for d,b in re.findall(r'content-desc="([^"]*)"[^>]*bounds="([^"]+)"',t) if 'الصوت' in d]
print(*(snd[0] if snd else (229,377)))
P
)
adb shell log -t BZLIVE "=== sound on"; adb shell input tap $X $Y; sleep 8; adb exec-out screencap -p > shots/a1.png
adb shell log -t BZLIVE "=== a recitation starts"; go "play/track-mxiv0lxgg6gr"; sleep 12; adb exec-out screencap -p > shots/a2.png
adb shell log -t BZLIVE "=== back home, the recitation playing"; adb shell input keyevent KEYCODE_BACK; sleep 6; adb exec-out screencap -p > shots/a3.png
adb shell log -t BZLIVE "=== the recitation paused"; adb shell input keyevent KEYCODE_MEDIA_PAUSE; sleep 8; adb exec-out screencap -p > shots/a4.png
timeout 20 adb logcat -d -s BZLIVE BZPL > shots/live.txt 2>&1 || true
timeout 20 adb shell dumpsys media_session | grep -i "state=" | head -5 > shots/ms.txt 2>&1 || true
timeout 20 adb logcat -d -b crash > shots/crash.txt 2>&1 || true
