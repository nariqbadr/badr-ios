set -x
P=com.bawazirquran.app
mkdir -p shots
adb root; sleep 3; adb logcat -P "" 2>/dev/null || true
adb shell settings put secure immersive_mode_confirmations confirmed; sleep 20; adb shell am broadcast -a android.intent.action.CLOSE_SYSTEM_DIALOGS; adb shell input keyevent KEYCODE_HOME; sleep 5
adb shell svc wifi enable; adb shell svc data enable
for i in $(seq 1 40); do adb shell "echo | toybox nc -w 4 bawazirquran.com 443" >/dev/null 2>&1 && { echo "net ok $i" > shots/net.txt; break; }; sleep 8; done
curl -fsSL "https://bawazirquran.com/wp-admin/admin-ajax.php?action=bz&do=track_times&id=track-mx93da4hxj9j" > shots/najm-times.json || true
adb install -r app.apk > shots/install.txt 2>&1
adb shell settings put global sysui_demo_allowed 1
adb shell am broadcast -a com.android.systemui.demo -e command enter
adb shell am broadcast -a com.android.systemui.demo -e command clock -e hhmm 0941
adb shell am broadcast -a com.android.systemui.demo -e command battery -e level 100 -e plugged false
adb shell am broadcast -a com.android.systemui.demo -e command network -e wifi show -e level 4
adb shell am broadcast -a com.android.systemui.demo -e command notifications -e visible false
X="--ez shot true --es lang ar --es theme silver --es tj 1 --ez makkah true --es uname 'عبدالرحمن بدر'"
T=track-mx93da4hxj9j
op() { adb shell am force-stop $P; timeout 40 adb shell "am start -W -n $P/.MainActivity $X --es open '$1'" > /dev/null; }
op "mushafplay/$T/392"; sleep 30
# the Tajweed mushaf following Sheikh Khalid's al-Najm to the end of the surah (its player under it)
adb logcat -c; op "mushafplay/$T/393"; sleep 5
adb shell cat /proc/uptime > shots/up-k.txt
adb shell screenrecord --time-limit 112 --bit-rate 16000000 /sdcard/m.mp4; sleep 2; adb pull /sdcard/m.mp4 shots/K.mp4; adb shell rm /sdcard/m.mp4
adb logcat -d -s BZRD > shots/bzrd-k.txt
# the full player with his recitation
op "mushafplay/$T/430"; sleep 8; timeout 40 adb shell "am start -W -n $P/.MainActivity $X --es open player" > /dev/null; sleep 5
adb shell screenrecord --time-limit 4 /sdcard/p.mp4; sleep 1; adb pull /sdcard/p.mp4 shots/P.mp4
timeout 20 adb logcat -d -b crash > shots/crash.txt 2>&1 || true
