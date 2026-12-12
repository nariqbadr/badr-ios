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
tapt() {  # tap the first element whose text or description holds $1
  timeout 30 adb shell uiautomator dump /sdcard/u.xml >/dev/null 2>&1; timeout 20 adb pull /sdcard/u.xml /tmp/u.xml >/dev/null 2>&1
  xy=$(python3 - "$1" <<'P'
import re,sys
t=open('/tmp/u.xml',encoding='utf8').read(); k=sys.argv[1]
for m in re.finditer(r'<node [^>]*>', t):
    n=m.group(0); tx=re.search(r' text="([^"]*)"',n).group(1)+' '+re.search(r'content-desc="([^"]*)"',n).group(1)
    if k in tx:
        a=list(map(int,re.findall(r'\d+',re.search(r'bounds="([^"]+)"',n).group(1)))); print((a[0]+a[2])//2,(a[1]+a[3])//2); break
P
); echo "tap '$1' -> $xy" >> shots/taps.txt; [ -n "$xy" ] && adb shell input tap $xy; }
adb logcat -c
op clipsave; sleep 25; adb exec-out screencap -p > shots/e1.png
for i in $(seq 1 90); do sleep 20; adb logcat -d -s BadrClip:* > shots/bc.txt 2>&1; grep -q "export done\|export failed" shots/bc.txt && break; done
adb exec-out screencap -p > shots/e2.png
for i in $(seq 1 60); do sleep 20; adb logcat -d -s BadrClip:* > shots/bc.txt 2>&1; grep -q "export done" shots/bc.txt && break; [ $(grep -c "export failed" shots/bc.txt) -ge 4 ] && break; done
adb exec-out screencap -p > shots/e3.png
timeout 30 adb logcat -d > shots/all.txt 2>&1
timeout 20 adb logcat -d -b crash > shots/crash.txt 2>&1 || true
