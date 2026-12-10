set -x
P=com.bawazirquran.app
T=track-mx93da4hxj9j
mkdir -p shots
adb root; sleep 3
adb shell settings put secure immersive_mode_confirmations confirmed; sleep 20; adb shell am broadcast -a android.intent.action.CLOSE_SYSTEM_DIALOGS; adb shell input keyevent KEYCODE_HOME; sleep 5
for i in 1 2 3 4 5 6; do adb shell ping -c1 -W3 8.8.8.8 >/dev/null 2>&1 && break; sleep 10; done
adb install -r app.apk > shots/install.txt 2>&1
adb shell settings put global sysui_demo_allowed 1
adb shell am broadcast -a com.android.systemui.demo -e command enter
adb shell am broadcast -a com.android.systemui.demo -e command clock -e hhmm 0941
adb shell am broadcast -a com.android.systemui.demo -e command battery -e level 100 -e plugged false
adb shell am broadcast -a com.android.systemui.demo -e command network -e wifi show -e level 4
adb shell am broadcast -a com.android.systemui.demo -e command network -e mobile show -e datatype none -e level 4
adb shell am broadcast -a com.android.systemui.demo -e command notifications -e visible false
# the recitation's audio, for the ad's sound
curl -fsSL "https://bawazirquran.com/wp-admin/admin-ajax.php?action=bz&do=data" | python3 -c "
import json,sys; d=json.load(sys.stdin); d=d.get('data',d)
r=[x for x in d['recitations'] if x['id']=='$T'][0]; print(r['audio'])" > shots/audio-url.txt
A=$(cat shots/audio-url.txt); case "$A" in http*) ;; *) A="https://bawazirquran.com/$A";; esac
curl -fsSL "$A" -o /tmp/najm.audio; ffmpeg -v error -y -ss 340 -t 80 -i /tmp/najm.audio -c:a libmp3lame -b:a 192k shots/najm-340-420.mp3 || cp /tmp/najm.audio shots/najm-full.audio
# 1) the Tajweed mushaf, page 548 (Al-Hashr 18–24): off, then on, off, on — recorded
adb shell am force-stop $P
timeout 40 adb shell "am start -W -n $P/.MainActivity --ez shot true --es lang ar --es theme silver --es tj 0 --es open 'page/548'" > /dev/null; sleep 16
adb shell screenrecord --time-limit 14 --bit-rate 12000000 /sdcard/tj.mp4 & RP=$!
sleep 3; adb shell input tap 260 320; sleep 4; adb shell input tap 260 320; sleep 2.5; adb shell input tap 260 320; sleep 5; wait $RP; sleep 2
adb pull /sdcard/tj.mp4 shots/R-tajweed.mp4; timeout 25 adb exec-out screencap -p > shots/S-tajweed.png
# 2) «اقرأ واستمع» from 5:58, recorded for 45 s (the place of the recitation logged against the clock)
adb shell am force-stop $P; adb logcat -c
timeout 40 adb shell "am start -W -n $P/.MainActivity --ez shot true --es lang ar --es theme silver --es open 'readplay/$T/358'" > /dev/null
sleep 6
adb shell cat /proc/uptime > shots/rec-start-uptime.txt
adb shell screenrecord --time-limit 45 --bit-rate 12000000 /sdcard/read.mp4 & RP=$!
sleep 47; wait $RP; sleep 2; adb pull /sdcard/read.mp4 shots/R-read.mp4
adb logcat -d -s BZRD > shots/bzrd.txt
timeout 25 adb exec-out screencap -p > shots/S-read.png
timeout 20 adb logcat -d -b crash > shots/crash.txt 2>&1 || true
